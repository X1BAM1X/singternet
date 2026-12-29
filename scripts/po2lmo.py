#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Minimal po2lmo compatible compiler for single-line LuCI .po files."""
import re, struct, sys

def sfh_hash(data: bytes, init: int) -> int:
    if not data:
        return 0
    h = init & 0xffffffff
    rem = len(data) & 3
    n = len(data) >> 2
    i = 0
    for _ in range(n):
        h = (h + int.from_bytes(data[i:i+2], 'little')) & 0xffffffff
        tmp = (((int.from_bytes(data[i+2:i+4], 'little') << 11) & 0xffffffff) ^ h) & 0xffffffff
        h = (((h << 16) & 0xffffffff) ^ tmp) & 0xffffffff
        i += 4
        h = (h + (h >> 11)) & 0xffffffff
    if rem == 3:
        h = (h + int.from_bytes(data[i:i+2], 'little')) & 0xffffffff
        h ^= (h << 16) & 0xffffffff
        b = data[i+2]
        sb = b if b < 128 else b - 256
        h = (h ^ ((sb << 18) & 0xffffffff)) & 0xffffffff
        h = (h + (h >> 11)) & 0xffffffff
    elif rem == 2:
        h = (h + int.from_bytes(data[i:i+2], 'little')) & 0xffffffff
        h ^= (h << 11) & 0xffffffff
        h = (h + (h >> 17)) & 0xffffffff
    elif rem == 1:
        b = data[i]
        sb = b if b < 128 else b - 256
        h = (h + sb) & 0xffffffff
        h ^= (h << 10) & 0xffffffff
        h = (h + (h >> 1)) & 0xffffffff
    h ^= (h << 3) & 0xffffffff
    h = (h + (h >> 5)) & 0xffffffff
    h ^= (h << 4) & 0xffffffff
    h = (h + (h >> 17)) & 0xffffffff
    h ^= (h << 25) & 0xffffffff
    h = (h + (h >> 6)) & 0xffffffff
    return h & 0xffffffff

def canon(s: str) -> str:
    return re.sub(r'[ \t\r\n\v\f]+', ' ', s).strip(' \t\r\n\v\f')

def unquote(s: str) -> str:
    out = []
    i = 0
    while i < len(s):
        c = s[i]
        if c == '\\' and i + 1 < len(s):
            n = s[i+1]
            out.append({'n': '\n', 'r': '\r', 't': '\t', '"': '"', '\\': '\\'}.get(n, n))
            i += 2
        else:
            out.append(c)
            i += 1
    return ''.join(out)

def parse_po(path):
    items = []
    cur = {}
    for raw in open(path, encoding='utf-8'):
        line = raw.rstrip('\n')
        if line.startswith('msgid "'):
            if cur.get('msgid') is not None and cur.get('msgstr') is not None:
                items.append((cur['msgid'], cur['msgstr']))
            cur = {'msgid': unquote(line[7:-1]), 'msgstr': None}
        elif line.startswith('msgstr "'):
            cur['msgstr'] = unquote(line[8:-1])
    if cur.get('msgid') is not None and cur.get('msgstr') is not None:
        items.append((cur['msgid'], cur['msgstr']))
    return items

def main():
    if len(sys.argv) != 3:
        sys.exit('Usage: po2lmo.py input.po output.lmo')
    data = bytearray()
    entries = []

    def add(key_id, val_id, val):
        nonlocal data
        raw = val.encode('utf-8')
        entries.append((key_id, val_id, len(data), len(raw)))
        data.extend(raw)
        data.extend(b'\0' * ((4 - (len(raw) % 4)) % 4))

    # plural formula entry
    add(0, 0, 'nplurals=2; plural=(n != 1);')
    seen = set()
    for msgid, msgstr in parse_po(sys.argv[1]):
        if msgid == '':
            continue
        key = canon(msgid)
        if key in seen:
            continue
        seen.add(key)
        val = msgstr
        if val == '' or val == key:
            continue
        kb = key.encode('utf-8')
        vb = val.encode('utf-8')
        kid = sfh_hash(kb, len(kb))
        vid = sfh_hash(vb, len(vb))
        if kid == vid:
            continue
        add(kid, 1, val)
    entries.sort(key=lambda e: e[0])
    idx_offset = len(data)
    for e in entries:
        data.extend(struct.pack('>IIII', *e))
    data.extend(struct.pack('>I', idx_offset))
    open(sys.argv[2], 'wb').write(data)
    print('wrote %s (%d entries, %d bytes)' % (sys.argv[2], len(entries), len(data)))

if __name__ == '__main__':
    main()
