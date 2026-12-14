"""Check or rebuild the public career periods from the reviewed research."""
import argparse
import hashlib
import json
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
RESEARCH = ROOT / 'research/member-careers/data'
OUTPUT = ROOT / 'data/member-careers/periods.json'
PERIOD_FIELDS = (
    'periodId', 'memberId', 'groupId', 'displayName', 'relationType',
    'startDate', 'startPrecision', 'endDate', 'endPrecision',
    'startDateBasis', 'endDateBasis', 'announcedDate', 'effectiveDate', 'sourceIds',
)
SOURCE_FIELDS = ('sourceId', 'url', 'title', 'publisher')
LU_PERIOD = 'period:rec28ldfRTiDPs:recvxAPQCF66Sl:group_membership:2025-04-29:main'
INTERVIEW = 'source:c3227224debd4745'
INTERVIEW_URL = ('https://www.hellokpop.com/interview/'
                 'udtt-talks-debut-dreams-and-the-making-of-school-rush-in-exclusive-interview/')


def indexed(rows, key):
    result = {row[key]: row for row in rows}
    if len(result) != len(rows) or not all(isinstance(k, str) and k for k in result):
        raise ValueError(f'Duplicate or empty {key}')
    return result


def event(date, precision, label):
    return {'date': date, 'precision': precision, 'label': label}


def apply_interview(period, source):
    # Reviewed in ebda468d. April 29 in the stable ID refers to UDTT's debut.
    identity = (period['groupId'], period['memberId'], period['displayName'], period['relationType'])
    if identity != ('rec28ldfRTiDPs', 'recvxAPQCF66Sl', 'UDTT', 'group_membership'):
        raise ValueError('Unexpected UDTT period identity')
    if (INTERVIEW not in period['sourceIds'] or source['url'] != INTERVIEW_URL
            or source['publishedAt'] != '2025-05-08' or source['publishedPrecision'] != 'day'
            or not any(row['recordType'] == 'member_period' and row['recordId'] == LU_PERIOD
                       for row in source['supports'])):
        raise ValueError('Missing or changed interview evidence for Lu Yuting')
    period.update(startDate=None, startPrecision=None, startDateBasis=None, sourceIds=[INTERVIEW])
    period['events'] = [event(source['publishedAt'], 'day', 'UDTT · 以新成员身份接受专访（精确入团日未公开）')]


def project_period(record):
    p = {k: record[k] for k in PERIOD_FIELDS}
    name, summary = record['displayName'], record['summaryZh']
    events = []
    # Dated reports and announcements are not individual membership endpoints.
    for group, marker, date, label in (
        ('GENBLUE', '', '2024-09-02', '随 GENBLUE 以《COCOCO》在韩国出道'),
        ('EVOLution', '', None, '参与 EVOLution《Mujuk》时期活动'),
        ('GIRLSET', '', '2025-08-15', 'JYP 公司报告以 GIRLSET 名义介绍四人阵容'),
        ('NewJeans', 'GQ', '2023-07-24', '以 NewJeans 成员身份接受 GQ《Get Up》专访'),
        ('PURPLE KISS', '2025年11月16日', '2025-11-16', 'PURPLE KISS 全部官方团体活动结束公告'),
        ('Cherry Bullet', '2024年4月22日', '2024-04-22', 'Cherry Bullet 官方团体活动结束公告'),
        ('Cherry Bullet', '2019年12月13日', '2019-12-13', '公司宣布其结束 Cherry Bullet 成员活动'),
        ('VVUP', '2024年8月29日', '2024-08-29', '公司宣布其结束 VVUP 成员活动'),
        ('woo!ah!', '2020-08-14', '2020-08-14', 'woo!ah! 离团公告'),
    ):
        if name == group and marker in summary:
            events.append(event(date, 'day' if date else None, label))
    if record['relationType'] == 'activity_interval':
        d = record['announcedDate']
        events.append(event(d['value'] if d else None, d['precision'] if d else None,
                            name.split(' · ')[0] + ' 暂停团体活动公告'))
    p['events'] = events
    return p


def build():
    raw = (RESEARCH / 'canonical.json').read_bytes()
    canonical = json.loads(raw.decode('utf-8'))
    records = indexed(canonical['memberPeriods'], 'periodId')
    sources = indexed(json.loads((RESEARCH / 'source-index.json').read_text('utf-8'))['sources'], 'sourceId')
    ledger = json.loads((RESEARCH / 'adoption-ledger.json').read_text('utf-8'))['records']
    reviewed = indexed([r for r in ledger if r['inputFile'] == 'member_periods.json'], 'id')
    if records.keys() != reviewed.keys() or LU_PERIOD not in records:
        raise ValueError('Career period inventory differs from the reviewed ledger')

    periods = {}
    for key, row in records.items():
        # Use the existing adoptedClaimHash encoding from research/member-careers/build.py.
        text = json.dumps(row, ensure_ascii=False, sort_keys=True, separators=(',', ':'))
        if (row['decision'] != reviewed[key]['decision']
                or hashlib.sha256(text.encode('utf-8')).hexdigest() != reviewed[key]['adoptedClaimHash']):
            raise ValueError(f'Unreviewed career period: {key}')
        if row['decision'] in ('accepted', 'accepted_with_revision'):
            periods[key] = project_period(row)
    apply_interview(periods[LU_PERIOD], sources[INTERVIEW])
    used = {key for p in periods.values() for key in p['sourceIds']}
    if not used <= sources.keys():
        raise ValueError('Missing career source')
    public_sources = []
    for key, source in sources.items():
        if key not in used:
            continue
        url = urlsplit(source['url'])
        if (url.scheme != 'https' or not url.hostname or url.username is not None or url.password is not None
                or not all(isinstance(source[k], str) and source[k].strip() for k in SOURCE_FIELDS)):
            raise ValueError(f'Invalid career source: {key}')
        public_sources.append({k: source[k] for k in SOURCE_FIELDS})
    return {
        'formatVersion': 'idol.member-career-periods.v1',
        'researchCutoff': canonical['researchCutoff'],
        'canonicalSha256': hashlib.sha256(raw).hexdigest(),
        'periods': list(periods.values()),
        'sources': public_sources,
    }


def existing_output():
    if OUTPUT.is_symlink() or OUTPUT.parent.resolve() != OUTPUT.parent:
        raise ValueError('Refusing linked output')
    return OUTPUT.read_bytes() if OUTPUT.exists() else None


def update(expected, previous):
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    stream = NamedTemporaryFile(dir=OUTPUT.parent, prefix='.periods-', delete=False)
    pending = Path(stream.name)
    try:
        with stream:
            stream.write(expected)
        if pending.read_bytes() != expected or existing_output() != previous:
            raise ValueError('Career projection changed during regeneration')
        pending.replace(OUTPUT)
    finally:
        pending.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--check', action='store_true', help='Check without writing (default)')
    mode.add_argument('--write', action='store_true', help='Regenerate the public projection if changed')
    args = parser.parse_args()
    previous = existing_output()
    result = build()
    expected = (json.dumps(result, ensure_ascii=False, indent=2) + '\n').encode('utf-8')
    status = 'matched'
    if previous is None or previous.replace(b'\r\n', b'\n') != expected:
        if not args.write:
            raise ValueError('periods.json is missing or stale. Review the input before using --write.')
        update(expected, previous)
        status = 'updated'
    print(f"{status}: {len(result['periods'])} periods, {len(result['sources'])} sources")


if __name__ == '__main__':
    try:
        main()
    except (KeyError, TypeError, ValueError, OSError) as error:
        raise SystemExit(f'Career projection failed: {error}') from error
