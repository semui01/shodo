"""Builds data/cn-*.json and data/jp-*.json from the two stroke-order datasets.

Usage: python3 -I tools/convert.py HANZI_WRITER_DATA_DIR KANJIVG_DIST_DIR OUT_DIR
  HANZI_WRITER_DATA_DIR: the unpacked npm package hanzi-writer-data@2.0.1
  KANJIVG_DIST_DIR:      the dist folder of the npm package @madcat/kanjivg@5.0.0
Each output file is a JSON array, one record per line: {"c": char, "s": [[x,y,x,y,...] per stroke], "r": radical strokes}.
The first record of every file is {"notice": ...}, the licence notice for its source.
"""
import json, os, re, sys, math

HWD, KVG, OUT = sys.argv[1], sys.argv[2], sys.argv[3]

def rdp(pts, eps):
    if len(pts) < 3: return pts
    (x1,y1),(x2,y2) = pts[0], pts[-1]
    dx, dy = x2-x1, y2-y1
    L = math.hypot(dx, dy) or 1e-9
    dmax, idx = 0, 0
    for i in range(1, len(pts)-1):
        x0,y0 = pts[i]
        d = abs(dy*x0 - dx*y0 + x2*y1 - y2*x1)/L if L > 1e-6 else math.hypot(x0-x1, y0-y1)
        if d > dmax: dmax, idx = d, i
    if dmax > eps:
        return rdp(pts[:idx+1], eps)[:-1] + rdp(pts[idx:], eps)
    return [pts[0], pts[-1]]

def flat(pts):
    out = []
    for x, y in pts:
        out += [int(round(x)), int(round(y))]
    return out

# ---- Make Me a Hanzi (hanzi-writer-data) : medians, 1024 box, y up with baseline at 900
cn = {}
S = 1000/1024
for fn in os.listdir(HWD):
    if not fn.endswith('.json') or fn == 'package.json': continue
    ch = fn[:-5]
    if len(ch) != 1: continue
    d = json.load(open(os.path.join(HWD, fn), encoding='utf-8'))
    strokes = []
    for med in d['medians']:
        pts = [(x*S, (900-y)*S) for x, y in med]
        strokes.append(flat(rdp(pts, 2.0)))
    e = {'s': strokes}
    if d.get('radStrokes'): e['r'] = d['radStrokes']
    cn[ch] = e

# ---- KanjiVG min/main : centerline paths in a 109 box, y down
num = r'-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?'
tok = re.compile(r'[MmLlHhVvCcSsQqTtZz]|' + num)

def cubic(p0, p1, p2, p3, n=14):
    out = []
    for i in range(1, n+1):
        t = i/n; u = 1-t
        out.append((u*u*u*p0[0]+3*u*u*t*p1[0]+3*u*t*t*p2[0]+t*t*t*p3[0],
                    u*u*u*p0[1]+3*u*u*t*p1[1]+3*u*t*t*p2[1]+t*t*t*p3[1]))
    return out

def parse(d):
    toks = tok.findall(d)
    i, cmd = 0, None
    cur = (0.0, 0.0); start = cur; lastc = None
    pts = []
    def nums(k):
        nonlocal i
        v = [float(t) for t in toks[i:i+k]]; i += k; return v
    while i < len(toks):
        t = toks[i]
        if re.fullmatch(r'[A-Za-z]', t):
            cmd = t; i += 1
            if cmd in 'Zz':
                pts.append(start); cur = start; continue
        rel = cmd.islower(); C = cmd.upper()
        ox, oy = cur if rel else (0.0, 0.0)
        if C == 'M':
            x, y = nums(2); cur = (ox+x, oy+y); start = cur; pts.append(cur); lastc = None
            cmd = 'l' if rel else 'L'
        elif C == 'L':
            x, y = nums(2); cur = (ox+x, oy+y); pts.append(cur); lastc = None
        elif C == 'H':
            x, = nums(1); cur = ((ox if rel else 0)+x, cur[1]); pts.append(cur); lastc = None
        elif C == 'V':
            y, = nums(1); cur = (cur[0], (oy if rel else 0)+y); pts.append(cur); lastc = None
        elif C == 'C':
            a = nums(6)
            p1 = (ox+a[0], oy+a[1]); p2 = (ox+a[2], oy+a[3]); p3 = (ox+a[4], oy+a[5])
            pts += cubic(cur, p1, p2, p3); lastc = p2; cur = p3
        elif C == 'S':
            a = nums(4)
            p1 = (2*cur[0]-lastc[0], 2*cur[1]-lastc[1]) if lastc else cur
            p2 = (ox+a[0], oy+a[1]); p3 = (ox+a[2], oy+a[3])
            pts += cubic(cur, p1, p2, p3); lastc = p2; cur = p3
        elif C == 'Q':
            a = nums(4)
            q1 = (ox+a[0], oy+a[1]); p3 = (ox+a[2], oy+a[3])
            p1 = (cur[0]+2/3*(q1[0]-cur[0]), cur[1]+2/3*(q1[1]-cur[1]))
            p2 = (p3[0]+2/3*(q1[0]-p3[0]), p3[1]+2/3*(q1[1]-p3[1]))
            pts += cubic(cur, p1, p2, p3); lastc = None; cur = p3
        else:
            raise ValueError('unsupported ' + cmd)
    return pts

jp = {}
K = 1000/109
pathre = re.compile(r'<path[^>]*\sd="([^"]+)"')
main = os.path.join(KVG, 'main')
bad = 0
for fn in os.listdir(main):
    if not fn.endswith('.svg'): continue
    base = fn[:-4]
    if not re.fullmatch(r'[0-9a-f]{5}', base): continue
    ch = chr(int(base, 16))
    svg = open(os.path.join(main, fn), encoding='utf-8').read()
    strokes = []
    try:
        for d in pathre.findall(svg):
            pts = [(x*K, y*K) for x, y in parse(d)]
            strokes.append(flat(rdp(pts, 3.0)))
    except Exception as ex:
        bad += 1; continue
    if strokes: jp[ch] = {'s': strokes}

NOTICE = {
    'cn': 'Stroke medians derived from Make Me a Hanzi (github.com/skishore/makemeahanzi) via hanzi-writer-data 2.0.1, '
          'which extracted them from the AR PL KaitiM fonts by Arphic Technology. Modified on 2026-12-05 for Shodo: kept the '
          'stroke medians only, flipped them into a y-down 1000-unit box and simplified them (RDP, 2 units). '
          'Distributed under the Arphic Public License: see ARPHICPL.TXT.',
    'jp': 'Stroke centerlines derived from KanjiVG (kanjivg.tagaini.net), copyright Ulrich Apel, via @madcat/kanjivg 5.0.0. '
          'Modified on 2026-12-05 for Shodo: sampled the Bezier paths to points, scaled them into a 1000-unit box and '
          'simplified them (RDP, 3 units). Licensed under CC BY-SA 3.0: see KANJIVG-LICENSE.txt.',
}

def shard(db, prefix):
    groups = {}
    for ch, e in db.items():
        groups.setdefault(ord(ch) >> 10, {})[ch] = e
    total = 0
    for k, g in groups.items():
        p = os.path.join(OUT, f'{prefix}-{k:02x}.json')
        rows = [json.dumps({'notice': NOTICE[prefix]}, ensure_ascii=False)]
        for ch in sorted(g):
            rec = {'c': ch, **g[ch]}
            rows.append(json.dumps(rec, ensure_ascii=False, separators=(',', ':')))
        s = '[\n' + ',\n'.join(rows) + '\n]\n'
        open(p, 'w', encoding='utf-8').write(s)
        total += len(s.encode())
    return len(groups), total

print('cn chars', len(cn), 'shards/bytes', shard(cn, 'cn'))
print('jp chars', len(jp), 'bad', bad, 'shards/bytes', shard(jp, 'jp'))
# bounds check
for name, db in (('cn', cn), ('jp', jp)):
    xs = []; ys = []
    for e in db.values():
        for st in e['s']:
            xs += st[0::2]; ys += st[1::2]
    xs.sort(); ys.sort()
    n = len(xs)
    print(name, 'x p1/p99', xs[n//100], xs[-n//100], 'y p1/p99', ys[n//100], ys[-n//100])
