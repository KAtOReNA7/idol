#!/usr/bin/env python3
"""Build/check the complete Space Grotesk WOFF2 or the VCHA title fallback.
Reproducible toolchain: fontTools 4.61.1 and Node 24.19.0 (built-in Brotli).
VCHA subset: fontTools 4.56.0 and Node 24.16.0 (built-in Brotli 1.2.0).
No downloads. Other Brotli versions may produce different compressed bytes.
From apps/idol-site: python scripts/build-spacegrotesk-woff2.py [--vcha] [--check]
The optional --vcha mode targets only the inline WOFF2 in vcha-artist.css.
The original TTF and OFL remain the source of truth and are never modified.
"""
import argparse
import base64
import hashlib
import io
from pathlib import Path
import re
import subprocess
import types

from fontTools.ttLib import TTFont
import fontTools.ttLib.woff2 as codec

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'public/fonts/SpaceGrotesk.ttf'
TARGET = ROOT / 'public/fonts/SpaceGrotesk.woff2'
SOURCE_SHA256 = 'acad6de1fc93436f5c0f1f4137751ef04f1aea3063e7036535970ffcfbd79f72'


def brotli(data, decompress=False, mode=2):
    # Bridge fontTools' Brotli interface to the already installed Node runtime.
    # Binary stdin/stdout only: neither font data nor temporary files are persisted.
    operation = ('z.brotliDecompressSync(data)' if decompress else
                 'z.brotliCompressSync(data,{params:{[z.constants.BROTLI_PARAM_MODE]:'
                 + str(mode) + ',[z.constants.BROTLI_PARAM_QUALITY]:11}})')
    code = ("const fs=require('node:fs'),z=require('node:zlib');"
            "const data=fs.readFileSync(0);process.stdout.write(" + operation + ');')
    return subprocess.run(['node', '-e', code], input=data,
                          stdout=subprocess.PIPE, check=True).stdout


def convert(source, preserve_table_bytes=False):
    codec.brotli = types.SimpleNamespace(
        MODE_FONT=2, MODE_TEXT=1,
        compress=lambda data, mode=2: brotli(data, mode=mode),
        decompress=lambda data: brotli(data, decompress=True))
    codec.haveBrotli = True
    font = TTFont(io.BytesIO(source), recalcTimestamp=False)
    font.flavor = 'woff2'
    if preserve_table_bytes:
        font.flavorData = codec.WOFF2FlavorData(transformedTables=set())
    output = io.BytesIO()
    font.save(output)
    return output.getvalue()


def verify(source, output):
    original = TTFont(io.BytesIO(source), recalcTimestamp=False)
    decoded = TTFont(io.BytesIO(output), recalcTimestamp=False)
    expected_removed = {'DSIG'} if 'DSIG' in original else set()
    assert set(original.keys()) - set(decoded.keys()) == expected_removed
    assert not (set(decoded.keys()) - set(original.keys()))
    if 'DSIG' in original:
        assert original['DSIG'].usNumSigs == 0
    assert original.getGlyphOrder() == decoded.getGlyphOrder()
    # WOFF2 normalization sets head bit 11 and recalculates the checksum.
    for key, value in vars(original['head']).items():
        if key == 'checkSumAdjustment':
            continue
        expected = value | 0x800 if key == 'flags' else value
        assert getattr(decoded['head'], key) == expected, ('head', key)
    for tag in original.keys()[1:]:
        if tag not in {'head', 'DSIG'}:
            assert original[tag].compile(original) == decoded[tag].compile(decoded), tag
    for name in original.getGlyphOrder():
        a, b = original['glyf'][name], decoded['glyf'][name]
        assert a.getCoordinates(original['glyf']) == b.getCoordinates(decoded['glyf']), name
        assert getattr(a, 'program', None) == getattr(b, 'program', None), name
    assert len(output) < len(source)
    return len(original.getGlyphOrder())


def vcha_fallback(source, check):
    from fontTools import subset
    from fontTools.varLib.instancer import instantiateVariableFont

    letters = 'VCHAGIRLSET'
    font = TTFont(io.BytesIO(source), recalcTimestamp=False)
    instantiateVariableFont(font, {'wght': 700}, inplace=True, updateFontNames=True)
    options = subset.Options()
    # Keep copyright, family/style, version and OFL records, including the license URL.
    options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14, 16, 17]
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(text=letters)
    subsetter.subset(font)
    static = io.BytesIO()
    font.save(static)
    output = convert(static.getvalue())
    verify(static.getvalue(), output)
    decoded = TTFont(io.BytesIO(output), recalcTimestamp=False)
    assert set(decoded.getBestCmap()) == set(map(ord, letters))
    assert decoded['OS/2'].usWeightClass == 700 and 'fvar' not in decoded
    assert 'GPOS' in decoded and 'Open Font License' in decoded['name'].getDebugName(13)

    target = ROOT / 'components/vcha-artist.css'
    css = target.read_bytes()
    marker = rb"(?<=font-family:VchaHeadlineFallback;src:url\('data:font/woff2;base64,)[A-Za-z0-9+/=]*(?='\))"
    updated, count = re.subn(marker, base64.b64encode(output), css)
    if count != 1:
        raise ValueError('Expected exactly one inline VchaHeadlineFallback face')
    if check and updated != css:
        raise ValueError('VCHA title fallback differs from the documented toolchain')
    if not check and updated != css:
        target.write_bytes(updated)
    print(f'VCHA and GIRLSET: {len(letters)} letters, static Bold, {len(output)} WOFF2 bytes')
    print('WOFF2 SHA256:', hashlib.sha256(output).hexdigest())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='verify committed bytes without writing')
    parser.add_argument('--vcha', action='store_true', help='generate only the inline title fallback')
    args = parser.parse_args()
    source = SOURCE.read_bytes()
    assert hashlib.sha256(source).hexdigest() == SOURCE_SHA256, 'Unexpected source font'
    if args.vcha:
        return vcha_fallback(source, args.check)
    output = convert(source)
    count = verify(source, output)
    if args.check:
        assert TARGET.read_bytes() == output, 'Regenerate WOFF2 with the documented toolchain'
    else:
        TARGET.write_bytes(output)
    print(f'Space Grotesk: {len(source)} -> {len(output)} bytes; {count} glyphs; all layout, hinting and variation tables preserved')
    print('WOFF2 SHA256:', hashlib.sha256(output).hexdigest())


if __name__ == '__main__':
    main()
