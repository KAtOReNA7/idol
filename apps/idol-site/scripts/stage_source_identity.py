"""Exact public stage identities. Never rewrites legacy YouTube source keys."""
import re
from urllib.parse import parse_qs, urlsplit

def require_stage(condition, message):
    if not condition:
        # Keep the validation exception type used by existing normalizer callers.
        raise AssertionError(message)


MAX_SAFE_INTEGER = 9007199254740991
SOURCE_CLASSES = {'official', 'reupload', 'third_party'}


def source_key(source):
    platform = source.get('platform', 'youtube')
    video_id = source.get('videoId')
    require_stage(isinstance(video_id, str), 'Video identity missing')
    if platform == 'x':
        media = source.get('xMedia')
        require_stage(re.fullmatch(r'[1-9][0-9]{0,19}', video_id), 'Invalid X post identity')
        require_stage(isinstance(media, dict) and set(media) == {'videoIndex'} and type(media['videoIndex']) is int and 1 <= media['videoIndex'] <= 4, 'X needs an explicit video index')
        require_stage(source.get('clip') is None and source.get('bilibili') is None, 'X clips or Bilibili identities are not supported')
        return f"x:{video_id}:video:{media['videoIndex']}"
    if platform == 'bilibili':
        require_stage(source.get('xMedia') is None, 'Bilibili cannot contain an X media identity')
        require_stage(re.fullmatch(r'BV[A-Za-z0-9]{10}', video_id), 'Invalid Bilibili BV identity')
        part = source.get('bilibili')
        require_stage(isinstance(part, dict) and set(part) == {'cid', 'page'}, 'Bilibili needs exact CID and page')
        require_stage(isinstance(part['cid'], str) and re.fullmatch(r'[1-9][0-9]{0,19}', part['cid']), 'Invalid Bilibili CID')
        require_stage(type(part['page']) is int and 0 < part['page'] <= MAX_SAFE_INTEGER, 'Invalid Bilibili page')
        key = f"bilibili:{video_id}:cid:{part['cid']}:p:{part['page']}"
        clip = source.get('clip')
        if clip is not None:
            require_stage(isinstance(clip, dict), 'Invalid Bilibili clip')
            start,end,total = (clip.get(k) for k in ('startSeconds','endSeconds','sourceDurationSeconds'))
            require_stage(all(type(v) is int for v in (start,end,total)) and 0 <= start < end <= total <= 86400, 'Invalid Bilibili clip bounds or full-part duration')
            proof = clip.get('evidence') or {}
            require_stage(isinstance(proof.get('note'), str) and proof['note'].strip() and isinstance(proof.get('urls'), list) and proof['urls'], 'Bilibili clip boundary evidence missing')
            key += f'@{start}-{end}'
        require_stage(len(key) <= 80, 'Stage source key exceeds save contract')
        return key
    require_stage(platform == 'youtube', 'Unsupported formal stage platform')
    require_stage(re.fullmatch(r'[A-Za-z0-9_-]{11}', video_id), 'Invalid YouTube identity')
    require_stage(source.get('bilibili') is None and source.get('xMedia') is None, 'YouTube identity cannot contain another platform media identity')
    clip = source.get('clip')
    if clip is None:
        return video_id
    require_stage(isinstance(clip, dict), 'Invalid YouTube clip')
    start, end = clip.get('startSeconds'), clip.get('endSeconds')
    require_stage(type(start) is int and type(end) is int and 0 <= start < end <= 86400,
                  'Invalid YouTube clip bounds')
    # During normalization the verified duration may still be on the source row.
    duration = clip.get('sourceDurationSeconds', source.get('fullVideoDurationSeconds'))
    if duration is not None:
        require_stage(type(duration) is int and end <= duration <= 86400, 'Invalid YouTube duration')
    return f'{video_id}@{start}-{end}'


def _youtube_seconds(value):
    if re.fullmatch(r'[0-9]+', value):
        return int(value)
    duration = re.fullmatch(r'(?:([0-9]+)h)?(?:([0-9]+)m)?(?:([0-9]+)s)?', value)
    require_stage(value and duration, 'Invalid YouTube time')
    hours, minutes, seconds = (int(part or 0) for part in duration.groups())
    return hours * 3600 + minutes * 60 + seconds


def _check_youtube_url(parsed, query, source):
    # Keep the same URL and clock rules as youtubeStageVideoId in stage-source.ts.
    ids = query.get('v', [])
    actual = None
    if parsed.hostname == 'youtu.be' and not ids:
        actual = parsed.path[1:]
    elif parsed.hostname in ('youtube.com', 'www.youtube.com', 'm.youtube.com'):
        if parsed.path in ('/watch', '/watch/') and len(ids) == 1:
            actual = ids[0]
        elif not ids:
            match = re.fullmatch(r'/(?:shorts|embed)/([^/]+)/?', parsed.path)
            actual = match[1] if match else None
    require_stage(not parsed.fragment and actual == source['videoId'], 'YouTube URL/video ID mismatch')
    starts = query.get('t', []) + query.get('start', []) + query.get('time_continue', [])
    ends = query.get('end', [])
    require_stage(len(starts) <= 1 and len(ends) <= 1, 'Ambiguous YouTube interval')
    clip = source.get('clip')
    if starts:
        require_stage(_youtube_seconds(starts[0]) == (clip['startSeconds'] if clip else 0),
                      'YouTube URL/clip start mismatch')
    if ends:
        require_stage(clip and _youtube_seconds(ends[0]) == clip['endSeconds'],
                      'YouTube URL/clip end mismatch')


def checked_identity(source):
    key = source_key(source)
    url = source.get('url')
    require_stage(isinstance(url, str), 'Source URL missing')
    parsed = urlsplit(url)
    require_stage(parsed.scheme == 'https' and not parsed.username and not parsed.password and not parsed.port, 'Invalid public source URL')
    query = parse_qs(parsed.query, keep_blank_values=True)
    if source.get('platform') == 'x':
        match = re.fullmatch(r'/[A-Za-z0-9_]{1,15}/status/([1-9][0-9]{0,19})/video/([1-4])', parsed.path)
        require_stage(parsed.hostname == 'x.com' and match and match[1] == source['videoId'] and int(match[2]) == source['xMedia']['videoIndex'] and not parsed.query and not parsed.fragment, 'X URL must identify the exact post and video index')
    elif source.get('platform', 'youtube') == 'bilibili':
        require_stage(parsed.hostname in ('bilibili.com', 'www.bilibili.com') and parsed.path in (
            '/video/' + source['videoId'], '/video/' + source['videoId'] + '/'), 'Bilibili URL/BV mismatch')
        expected = {'p': [str(source['bilibili']['page'])]}
        if 'cid' in query:
            expected['cid'] = [source['bilibili']['cid']]
        require_stage(query == expected and not parsed.fragment, 'Bilibili URL must explicitly identify the exact page and CID')
    else:
        _check_youtube_url(parsed, query, source)
    return key


def checked_likes(source):
    raw = source.get('likes')
    value = raw.get('value') if isinstance(raw, dict) else raw
    precision = raw.get('precision') if isinstance(raw, dict) else source.get('likesPrecision')
    display = raw.get('display') if isinstance(raw, dict) else source.get('likesDisplay')
    metric = raw.get('metric', 'likes') if isinstance(raw, dict) else source.get('likesMetric', 'likes')
    require_stage(metric == 'likes', 'Views, coins and favorites cannot be substituted for likes')
    if precision is None and value is None:
        precision = 'unknown'
    require_stage(precision in ('exact', 'rounded', 'unknown'), 'Invalid likes precision')
    if precision == 'exact':
        require_stage(type(value) is int and 0 <= value <= MAX_SAFE_INTEGER, 'Invalid exact likes')
    else:
        require_stage(value is None, 'Unknown or rounded likes require null numeric value')
    require_stage(display is None or isinstance(display, str) and display.strip(), 'Invalid likes display')
    return {'value': value, 'display': display or (str(value) if precision == 'exact' else '未知'), 'precision': precision}


def comparison_group(source):
    platform = source.get('platform', 'youtube')
    if platform == 'x':
        require_stage(source.get('likesScope') == 'whole_post', 'X post likes cannot be ranked as per-video likes')
        return platform, 'whole_post', 'likes'
    scope = source.get('likesScope', 'whole_video' if platform == 'bilibili' or source.get('clip') else 'performance')
    require_stage(scope in ('performance', 'whole_video'), 'Unknown likes scope')
    return platform, scope, 'likes'
