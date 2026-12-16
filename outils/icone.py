# Dessine l'icône de l'écran d'accueil (PNG, sans dépendance).
import zlib, struct, math, sys
def png(n, path):
    S = 3; px = []
    def col(x, y):
        cx = cy = n / 2; dx, dy = x - cx, y - cy; r = math.hypot(dx, dy)
        bg = (4, 18, 28)
        R = n * 0.36
        water = cy + n * 0.02 + n * 0.025 * math.sin(x / n * 2 * math.pi * 2)
        if abs(r - n * 0.40) < n * 0.012: return (233, 238, 240)
        if r < R:
            if y > water: return (31, 111, 139) if y < water + n * 0.1 else (14, 70, 92)
            # aiguille vers 10 h 30 (montante)
            a = math.radians(-50); ux, uy = math.sin(a), -math.cos(a)
            t = dx * ux + dy * uy; d = abs(dx * uy - dy * ux)
            if -n*0.03 < t < R * 0.9 and d < n * 0.018: return (232, 196, 138)
            return (10, 34, 48)
        return bg
    rows = []
    for y in range(n):
        row = bytearray([0])
        for x in range(n):
            acc = [0, 0, 0]
            for sy in range(S):
                for sx in range(S):
                    c = col(x + (sx + .5) / S, y + (sy + .5) / S)
                    for i in range(3): acc[i] += c[i]
            row += bytes(int(v / S / S) for v in acc)
        rows.append(bytes(row))
    raw = zlib.compress(b''.join(rows), 9)
    def chunk(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', n, n, 8, 2, 0, 0, 0)) + chunk(b'IDAT', raw) + chunk(b'IEND', b''))
png(180, 'icone-180.png'); png(512, 'icone-512.png')
