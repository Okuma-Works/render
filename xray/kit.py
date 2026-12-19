"""The X-ray kit on chart paper: see-through things drawn in survey ink, one datum red. No lights and no glow: a surface is
darkest where it turns away from the camera, so it draws its own outline. The frame comes out with a clear background and is
laid on the Foreign Yield survey sheet afterwards.

Everything belongs to a Group. A film sets, for every frame, each group's gain (0 hidden, 1 drawn), red (0 ink, 1 datum red),
cut (only what lies below this height is drawn: things grow from the ground), place, size and turn."""
import bpy, bmesh, math, random
from mathutils import Vector, Matrix

INK, RED, SHOAL, MUTED, LAND, STEEL, DEEP = "#14304A", "#C8401E", "#A9CBCF", "#45596B", "#F7F5EF", "#4E7C97", "#2F7E90"
scene = None

def start():
    global scene
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    return scene

def rgb(h):
    c = [int(h.lstrip("#")[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c] + [1]

# ---------- materials ----------
_m, _near, _far = {}, [], []
CUT = 8000.0                                                 # metres covered by the cut channel, centred on 0

def xray(color, fill=.05, rim=.8, power=2.2, fade=1.0):
    key = (color, fill, rim, power, fade)
    if key in _m: return _m[key]
    m = bpy.data.materials.new("x%d" % len(_m)); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links; n.clear()
    def math_(op, a, b, c=None, clamp=False):
        q = n.new("ShaderNodeMath"); q.operation = op; q.use_clamp = clamp
        for i, v in enumerate((a, b, c)):
            if v is None: continue
            if isinstance(v, (int, float)): q.inputs[i].default_value = v
            else: l.new(v, q.inputs[i])
        return q.outputs[0]
    lw = n.new("ShaderNodeLayerWeight"); lw.inputs["Blend"].default_value = .5
    a = math_("MULTIPLY_ADD", math_("POWER", lw.outputs["Facing"], power), rim, fill, True) if rim else fill
    info = n.new("ShaderNodeObjectInfo")                    # the object's colour carries cut, red and gain
    sep = n.new("ShaderNodeSeparateColor"); l.new(info.outputs["Color"], sep.inputs[0])
    a = math_("MULTIPLY", a, info.outputs["Alpha"])
    geo = n.new("ShaderNodeNewGeometry"); xyz = n.new("ShaderNodeSeparateXYZ"); l.new(geo.outputs["Position"], xyz.inputs[0])
    level = math_("MULTIPLY_ADD", sep.outputs[0], CUT, -CUT / 2)
    a = math_("MULTIPLY", a, math_("MULTIPLY", math_("SUBTRACT", level, xyz.outputs[2]), 6.0, None, True))
    cam = n.new("ShaderNodeCameraData"); mr = n.new("ShaderNodeMapRange")           # what is far is lighter, as on an engraving
    l.new(cam.outputs["View Z Depth"], mr.inputs["Value"])
    mr.inputs["To Min"].default_value, mr.inputs["To Max"].default_value = 1, 1 - .62 * fade
    _near.append(mr.inputs["From Min"]); _far.append(mr.inputs["From Max"])
    a = math_("MULTIPLY", a, mr.outputs[0])
    mixc = n.new("ShaderNodeMix"); mixc.data_type = "RGBA"
    ca, cb, cf, co = [s for s in mixc.inputs if s.type == "RGBA"][0], [s for s in mixc.inputs if s.type == "RGBA"][1], mixc.inputs[0], [s for s in mixc.outputs if s.type == "RGBA"][0]
    ca.default_value, cb.default_value = rgb(color), rgb(RED); l.new(sep.outputs[1], cf)
    tr, em, mix, out = n.new("ShaderNodeBsdfTransparent"), n.new("ShaderNodeEmission"), n.new("ShaderNodeMixShader"), n.new("ShaderNodeOutputMaterial")
    l.new(co, em.inputs["Color"])
    l.new(a, mix.inputs[0]); l.new(tr.outputs[0], mix.inputs[1]); l.new(em.outputs[0], mix.inputs[2]); l.new(mix.outputs[0], out.inputs["Surface"])
    _m[key] = m
    return m

def line(color=INK, a=.9, fade=1.0): return xray(color, a, 0, 1, fade)

def depth(d, span):
    for s in _near: s.default_value = max(.01, d - span * .35)
    for s in _far: s.default_value = d + span * .75

# ---------- groups ----------
class Group:
    all = {}
    def __init__(self, name, parent=None):
        self.name, self.objs = name, []
        self.pivot = bpy.data.objects.new("G_" + name, None); scene.collection.objects.link(self.pivot)
        if parent: self.pivot.parent = parent.pivot
        self.gain, self.red, self.cut, self.drawn = 0.0, 0.0, None, 1.0
        self._last = None
        Group.all[name] = self
    def add(self, ob):
        ob.parent = self.pivot; scene.collection.objects.link(ob); self.objs.append(ob); return ob
    def put(self, loc=None, size=None, turn=None, tilt=None):
        if loc is not None: self.pivot.location = loc
        if size is not None: self.pivot.scale = (size,) * 3 if isinstance(size, (int, float)) else size
        if turn is not None or tilt is not None: self.pivot.rotation_euler = (tilt or 0, 0, turn or 0)
        return self
    def clone(self, name, parent=None):
        g = Group(name, parent)
        for o in self.objs: g.add(bpy.data.objects.new(o.name, o.data))
        return g
    def flush(self):
        now = (round(self.gain, 4), round(self.red, 4), None if self.cut is None else round(self.cut, 3), round(self.drawn, 4))
        if now == self._last: return
        self._last = now
        hide = self.gain < .004
        c = 1.0 if self.cut is None else max(0, min(1, self.cut / CUT + .5))
        for o in self.objs:
            o.hide_render = hide
            if hide: continue
            o.color = (c, self.red, 0, self.gain)
            if o.type == "CURVE" and abs(o.data.bevel_factor_end - max(.0001, self.drawn)) > 1e-5:      # against what the curve has now: it is not touched while hidden
                o.data.bevel_factor_end = max(.0001, self.drawn)

def flush():
    for g in Group.all.values(): g.flush()

# ---------- drawing ----------
class Pen:
    """Draws into a group, in the group's own units."""
    def __init__(self, group, o=(0, 0, 0), s=1.0, turn=0.0, weight=1.0):
        self.g, self.o, self.s, self.c, self.sn, self.lines, self.w = group, Vector(o), s, math.cos(turn), math.sin(turn), {}, weight
    def p(self, x, y, z): return self.o + self.s * Vector((x * self.c - y * self.sn, x * self.sn + y * self.c, z))
    def mesh(self, verts, faces, mat, smooth=False):
        me = bpy.data.meshes.new("m"); me.from_pydata([self.p(*v) for v in verts], [], faces); me.materials.append(mat)
        if smooth: me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
        me.update(); return self.g.add(bpy.data.objects.new("m", me))
    def path(self, pts, r, mat, closed=False):
        self.lines.setdefault((mat.name, r), (mat, []))[1].append(([self.p(*q) for q in pts], closed))
    def dash(self, a, b, n, r, mat, duty=.6):
        A, B = Vector(a), Vector(b)
        for i in range(n): self.path([A.lerp(B, (i + .5 - duty / 2) / n), A.lerp(B, (i + .5 + duty / 2) / n)], r, mat)
    def box(self, a, b, mat, edge=None, r=.018):
        (x0, y0, z0), (x1, y1, z1) = a, b
        v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
        if mat: self.mesh(v, [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], mat)
        if edge:
            self.path(v[:4], r, edge, True); self.path(v[4:], r, edge, True)
            for i in range(4): self.path([v[i], v[i + 4]], r, edge)
    def soft(self, a, b, mat, bevel=.12):
        c, d = [(p + q) / 2 for p, q in zip(a, b)], [abs(q - p) for p, q in zip(a, b)]
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts: v.co = Vector((v.co.x * d[0], v.co.y * d[1], v.co.z * d[2]))
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, min(d) * .45), segments=4, profile=.5, affect="EDGES")
        verts = [(v.co.x + c[0], v.co.y + c[1], v.co.z + c[2]) for v in bm.verts]; bm.verts.index_update()
        faces = [tuple(v.index for v in f.verts) for f in bm.faces]; bm.free()
        self.mesh(verts, faces, mat, True)
    def ball(self, c, r, mat, sz=1.0):
        n, k = 24, 14
        v = [(c[0] + r * math.sin(math.pi * j / k) * math.cos(2 * math.pi * i / n), c[1] + r * math.sin(math.pi * j / k) * math.sin(2 * math.pi * i / n), c[2] + sz * r * math.cos(math.pi * j / k)) for j in range(k + 1) for i in range(n)]
        self.mesh(v, [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(k) for i in range(n)], mat, True)
    def lathe(self, prof, c, axis, mat, n=72):
        v = []
        for r, h in prof:
            for i in range(n):
                a = 2 * math.pi * i / n
                v.append((c[0] + r * math.cos(a), c[1] + h, c[2] + r * math.sin(a)) if axis == "y" else (c[0] + r * math.cos(a), c[1] + r * math.sin(a), c[2] + h))
        self.mesh(v, [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(prof) - 1) for i in range(n)], mat, True)
    def ring(self, c, rad, r, mat, axis="y", n=72):
        self.path([(c[0] + rad * math.cos(2 * math.pi * i / n), c[1], c[2] + rad * math.sin(2 * math.pi * i / n)) if axis == "y" else (c[0] + rad * math.cos(2 * math.pi * i / n), c[1] + rad * math.sin(2 * math.pi * i / n), c[2]) for i in range(n)], r, mat, True)
    def sheet(self, x0, y0, x1, y1, f, mat, nx=48, ny=36):
        v = [(x0 + (x1 - x0) * i / nx, y0 + (y1 - y0) * j / ny, f(x0 + (x1 - x0) * i / nx, y0 + (y1 - y0) * j / ny)) for j in range(ny + 1) for i in range(nx + 1)]
        self.mesh(v, [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)], mat, True)
    def slab(self, rings, z, h, mat, ed=None, r=.02, foot=True):
        """A flat shape with holes, raised by h."""
        if mat:
            cu = bpy.data.curves.new("s", "CURVE"); cu.dimensions = "2D"; cu.fill_mode = "BOTH"; cu.extrude = h / 2
            for ring in rings:
                sp = cu.splines.new("POLY"); sp.points.add(len(ring) - 1); sp.use_cyclic_u = True
                for q, (x, y) in zip(sp.points, ring): q.co = (*self.p(x, y, 0).xy, 0, 1)
            cu.materials.append(mat); ob = bpy.data.objects.new("s", cu); ob.location.z = self.o.z + self.s * (z + h / 2)
            cu.bevel_factor_end = 1; self.g.add(ob)
        if ed:
            for ring in rings:
                self.path([(x, y, z + h) for x, y in ring], r, ed, True)
                if foot and h > .05: self.path([(x, y, z) for x, y in ring], r * .5, ed, True)
    def done(self):
        for (_, r), (mat, splines) in self.lines.items():
            cu = bpy.data.curves.new("c", "CURVE"); cu.dimensions = "3D"; cu.bevel_depth, cu.bevel_resolution = r * self.s * self.w, 2
            for pts, closed in splines:
                sp = cu.splines.new("POLY"); sp.points.add(len(pts) - 1); sp.use_cyclic_u = closed
                for q, co in zip(sp.points, pts): q.co = (*co, 1)
            cu.materials.append(mat); self.g.add(bpy.data.objects.new("c", cu))
        self.lines = {}

# ---------- things ----------
def palm(d, x, y, z, h, lean, seed):
    rnd = random.Random(seed)
    trunk, vein = xray(STEEL, .05, .8, 1.5), line(INK, .62)
    pts = [(x + lean * (t / 14) ** 2, y + .25 * lean * (t / 14) ** 2, z + h * t / 14) for t in range(15)]
    d.path(pts, .10, trunk)
    for q in pts[1:]: d.ring(q, .115, .010, vein, "z", 14)
    top = pts[-1]
    for k in range(13):
        a = 2 * math.pi * k / 13 + rnd.uniform(-.15, .15); L = rnd.uniform(1.7, 2.3); up = rnd.uniform(.35, 1.0)
        rib = [(top[0] + L * t * math.cos(a), top[1] + L * t * math.sin(a), top[2] + up * t * 1.5 - 1.9 * t * t) for t in [i / 12 for i in range(13)]]
        d.path(rib, .012, vein); v, f = [], []
        for i in range(2, 13):
            for side in (-1, 1):
                w = .55 * math.sin(math.pi * min(1, .12 + i / 13)) + .08; bx, by, bz = rib[i]; b0 = rib[i - 1]
                v += [b0, (bx, by, bz), (bx + side * w * -math.sin(a) + .22 * math.cos(a), by + side * w * math.cos(a) + .22 * math.sin(a), bz - .32 * w)]
                n = len(v); f.append((n - 3, n - 2, n - 1))
        d.mesh(v, f, xray(DEEP, .34, .3, 1.2))

def person(d, x, y, z, turn=0.0, h=1.75):
    """A small glass figure with its bones showing, for scale."""
    e = Pen(d.g, d.p(x, y, z), d.s * h / 1.75, turn); e.lines, e.w = d.lines, d.w
    skin, bone = xray(STEEL, .10, .85, 1.4), line(INK, .85)
    e.ball((0, 0, 1.62), .115, skin, 1.2)
    e.lathe([(.02, 1.50), (.055, 1.48), (.06, 1.42), (.20, 1.37), (.215, 1.25), (.165, 1.02), (.185, .88), (.17, .80), (.02, .78)], (0, 0, 0), "z", skin, 28)
    for s in (-1, 1):
        for a, b, r0, r1 in (((s * .10, 0, .84), (s * .11, -.02, .46), .085, .06), ((s * .11, -.02, .46), (s * .12, .02, .05), .058, .038), ((s * .215, 0, 1.36), (s * .27, .02, 1.08), .05, .04), ((s * .27, .02, 1.08), (s * .25, -.10, .82), .038, .028)):
            e.path([a, b], (r0 + r1) / 2, skin); e.path([a, b], .010, bone)
        e.soft((s * .12 - .045, -.17, 0), (s * .12 + .045, .06, .07), skin, .03)
    e.path([(0, .02, .84), (0, .05, 1.1), (0, .02, 1.5)], .012, bone)
    for k in range(5): e.ring((0, 0, 1.06 + .07 * k), .13 + .012 * k, .006, bone, "z", 18)

def deed(d, c, w, tilt=.0, seal=RED, blank=False):
    """The title: a sheet with ruled lines and a red seal. Stands facing -y."""
    h = w * 1.35
    f = lambda u, v: (c[0] + (u - .5) * w, c[1] + tilt * (v - .5) * h + .05 * w * math.sin(u * 3.1 + v * 2), c[2] + (v - .5) * h)
    n = 18; mat_line = line(INK, .95, .3)
    d.mesh([f(i / n, j / n) for j in range(n + 1) for i in range(n + 1)], [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(n) for i in range(n)], xray(LAND, .93, 0, 1, .2), True)
    e = [f(i / n, 0) for i in range(n)] + [f(1, j / n) for j in range(n)] + [f(1 - i / n, 1) for i in range(n)] + [f(0, 1 - j / n) for j in range(n)]
    d.path(e, .013 * w, mat_line, True)
    def rule(v, a, b, r): d.path([(q[0], q[1] - .012 * w, q[2]) for q in (f(a + (b - a) * i / 10, v) for i in range(11))], r * w, mat_line)
    rule(.86, .24, .76, .022)
    for k, v in enumerate([.74, .67, .60, .53, .46, .39]): rule(v, .12, .88 if k % 3 < 2 else .6, .007)
    rule(.17, .12, .46, .007)
    s = f(.74, .19)
    for r in (.105, .078): d.ring((s[0], s[1] - .03 * w, s[2]), r * w, .010 * w, line(seal, 1, .2))
    d.ball((s[0], s[1] - .05 * w, s[2]), .05 * w, line(seal, 1, .2))

TEAR = [(.50, 0), (.46, .10), (.55, .19), (.47, .31), (.56, .42), (.45, .53), (.54, .64), (.46, .77), (.55, .88), (.50, 1)]
def half_deed(d, w, side, seal=RED):
    """Half of a torn title, on its own origin. The two halves together are the whole sheet."""
    h = w * 1.35; P = lambda u, v, y=0: ((u - .5) * w, y, (v - .5) * h); ink = line(INK, .95, .3); e = float(side)
    def edge(v):
        for (u0, v0), (u1, v1) in zip(TEAR, TEAR[1:]):
            if v <= v1: return u0 + (u1 - u0) * (v - v0) / (v1 - v0)
        return .5
    vs, fs = [], []
    for u, v in TEAR: vs += [P(e, v), P(u, v)]
    for i in range(len(TEAR) - 1): fs.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
    d.mesh(vs, fs, xray(LAND, .95, 0, 1, .2)); d.path([P(u, v) for u, v in TEAR][:1] + [P(e, 0), P(e, 1), P(.5, 1)], .013 * w, ink)
    def rule(v, a, b, r):
        m = edge(v); a, b = (a, min(b, m)) if side == 0 else (max(a, m), b)
        if b > a: d.path([P(a, v, -.05), P(b, v, -.05)], r * w, ink)
    rule(.86, .24, .76, .022)
    for k, v in enumerate([.74, .67, .60, .53, .46, .39]): rule(v, .12, .88 if k % 3 < 2 else .6, .007)
    rule(.17, .12, .46, .007)
    if side:
        s = P(.76, .19, -.15)
        for r in (.105, .078): d.ring(s, r * w, .010 * w, line(seal, 1, .2))
        d.ball(s, .05 * w, line(seal, 1, .2))

def gap(d, c, w, mat=None):
    """Where a title should be: a dashed outline."""
    h = w * 1.35; m = mat or line(RED, 1, .2)
    q = [(c[0] - w / 2, c[1], c[2] - h / 2), (c[0] + w / 2, c[1], c[2] - h / 2), (c[0] + w / 2, c[1], c[2] + h / 2), (c[0] - w / 2, c[1], c[2] + h / 2)]
    for i in range(4): d.dash(q[i], q[(i + 1) % 4], 6 if i % 2 == 0 else 8, .020 * w, m)

def house(name, parent=None, deep=True, pool=True, palms=True, people=True, weight=1.0):
    """A two-storey beach villa, 12 x 8 m, the sea on the -y side. Returns its layers as groups: shell, bones, inside, water, power, garden."""
    G = {k: Group(f"{name}.{k}", parent) for k in ("shell", "bones", "inside", "water", "power", "garden")}
    S, B, I, Wt, P, Ga = [Pen(G[k], weight=weight) for k in ("shell", "bones", "inside", "water", "power", "garden")]
    glass, wall = xray(SHOAL, .16, .25, 2), xray(SHOAL, .10, .22, 2)
    slab, edge, thin = xray(STEEL, .13, .20, 2), line(INK, .92), line(INK, .38)
    bone, soft = xray(STEEL, .10, .85, 1.5), xray(INK, .16, .80, 1.5)
    water, power = line(DEEP, .95), line(MUTED, .9)
    X, Y = 6, 4
    S.box((-X, -Y, -.3), (X, Y, 0), slab, edge, .03)
    S.box((-X - .4, -Y - 1.2, 3.0), (X + .4, Y + .2, 3.3), slab, edge, .03)
    S.box((-X - .5, -Y - .6, 6.2), (2.9, Y + .4, 6.45), slab, edge, .03)
    for x in (-X + .2, -2, 2.2, X - .2):
        for y in (-Y + .2, Y - .2):
            B.path([(x, y, -2.2 if deep else -.3), (x, y, 3)], .12, bone)
            if x < 2.5: B.path([(x, y, 3.3), (x, y, 6.2)], .10, bone)
            if deep: B.soft((x - .5, y - .5, -2.5), (x + .5, y + .5, -2.15), bone, .1)
    for y in (-Y + .2, Y - .2): B.path([(-X + .2, y, -.15), (X - .2, y, -.15)], .06, bone); B.path([(-X + .2, y, 3.15), (X - .2, y, 3.15)], .06, bone)
    for x0, x1, z0, z1, n in ((-X, X, 0, 3, 8), (-X, 2.5, 3.3, 6.2, 6)):
        S.box((x0, -Y, z0), (x1, -Y + .06, z1), glass)
        for i in range(n + 1): x = x0 + (x1 - x0) * i / n; S.path([(x, -Y, z0), (x, -Y, z1)], .022, edge)
        S.path([(x0, -Y, z0 + .95 * (z1 - z0)), (x1, -Y, z0 + .95 * (z1 - z0))], .012, thin)
        S.box((x0, Y - .2, z0), (x1, Y, z1), wall, thin, .016); S.box((x0, -Y, z0), (x0 + .2, Y, z1), wall, thin, .016); S.box((x1 - .2, -Y, z0), (x1, Y, z1), wall, thin, .016)
        for k in range(1, 9): z = z0 + (z1 - z0) * k / 9; S.path([(x1, -Y, z), (x1, Y, z)], .006, thin)
    S.box((-1.9, -1, 0), (-1.8, Y, 3), wall, thin, .012); S.box((-2.2, -2, 3.3), (-2.1, Y, 6.2), wall, thin, .012)
    for x in [-X - .3 + i * (2 * X + .6) / 22 for i in range(23)]: S.path([(x, -Y - 1.1, 3.3), (x, -Y - 1.1, 4.2)], .009, thin)
    S.path([(-X - .3, -Y - 1.1, 4.2), (X + .3, -Y - 1.1, 4.2)], .024, edge)
    for i in range(14): I.box((-1.4 + i * .26, 2.2, i * .22), (-1.14 + i * .26, 3.5, i * .22 + .2), xray(STEEL, .05, .2, 2), thin, .009)
    I.soft((3.2, -2.9, .15), (5.4, -2.0, .55), soft); I.soft((3.2, -2.1, .5), (5.4, -1.8, 1.1), soft); I.soft((3.8, -3.6, .35), (4.9, -3.15, .45), soft, .05)
    I.soft((-5.3, .2, .0), (-2.5, 1.1, .95), soft, .06); I.soft((-5.6, 2.9, .0), (-2.4, 3.6, 2.2), soft, .06)
    for x in (-4.8, -3.9, -3.0): I.lathe([(.02, .62), (.2, .66), (.2, .72), (.02, .74)], (x, -.2, 0), "z", soft, 20); I.path([(x, -.2, 0), (x, -.2, .62)], .025, soft)
    I.soft((-5.2, -2.6, 3.5), (-3.0, .2, 3.95), soft, .15); I.soft((-5.2, -.3, 3.9), (-4.2, .1, 4.1), soft); I.soft((-4.0, -.3, 3.9), (-3.0, .1, 4.1), soft); I.soft((-5.3, .2, 3.4), (-2.9, .35, 4.7), soft, .06)
    I.soft((.2, 1.6, 3.35), (1.9, 2.5, 3.95), soft, .25)
    Wt.path([(-1.6, 3.7, -1.6 if deep else 0), (-1.6, 3.7, 5.6)], .05, water)
    for pts in ([(-1.6, 3.7, .5), (-5.4, 3.7, .5), (-5.4, 3.0, .5), (-5.4, 3.0, 1.0)], [(-1.6, 3.7, 3.6), (1.0, 3.7, 3.6), (1.0, 2.6, 3.6), (1.0, 2.6, 4.0)], [(-1.6, 3.7, 5.6), (1.6, 3.7, 5.6), (1.6, 2.2, 5.6)]): Wt.path(pts, .036, water)
    P.path([(5.7, 3.6, -.9 if deep else 0), (5.7, 3.6, 2.85)], .03, power)
    for z, xs in ((2.85, (-4, 0, 4.3)), (6.05, (-4, .6))):
        P.path([(5.7, 3.6, z), (5.7, -1, z)] if z < 3 else [(5.7, 3.6, 2.85), (2.2, 3.6, 2.85), (2.2, 3.6, z), (2.2, -1, z)], .018, power); P.path([(5.7 if z < 3 else 2.2, -1, z), (xs[0], -1, z)], .018, power)
        for x in xs: P.path([(x, -1, z), (x, -1, z - .55)], .010, power); P.ball((x, -1, z - .66), .13, xray(INK, .7, .2, 1))
    if pool:
        Ga.box((-4.6, -Y - 4.9, -1.4), (3.2, -Y - 2.2, -.12), xray(SHOAL, .28, .2, 2), line(DEEP, .9), .024)
        Ga.sheet(-4.6, -Y - 4.9, 3.2, -Y - 2.2, lambda x, y: -.28 + .05 * math.sin(2.1 * x + 1.3 * y) * math.sin(2.7 * y - x), xray(DEEP, .22, .9, 1.5), 48, 20)
    if palms: palm(Ga, 7.2, -5.6, 0, 6.4, 1.0, 1); palm(Ga, -7.6, -4.2, 0, 5.2, -.9, 2); palm(Ga, 7.6, 1.5, 0, 7.4, .7, 3)
    if people: person(Ga, 4.6, -6.4, 0, .4); person(Ga, -3.4, -5.0, 3.3, -.3)
    for d in (S, B, I, Wt, P, Ga): d.done()
    return G

PLOT = (-9, -10, 9, 6)
def plot(name, parent=None, mine=True, depth_=3.2, weight=1.0):
    """The land underneath: this is what the title is about. Drawn solid when owned, hatched red when not."""
    g = Group(name, parent); d = Pen(g, weight=weight); G = PLOT
    ed = line(INK if mine else RED, .95)
    if mine:
        d.sheet(*G, lambda x, y: -.12 + .03 * math.sin(x * 1.2) * math.cos(y), xray(LAND, .55, 0, 1))
        for k, z in enumerate((-1.0, -1.8, -2.6)): d.sheet(*G, lambda x, y, z=z, k=k: z + .18 * math.sin(.55 * x + k * 2) * math.cos(.5 * y + k), xray(STEEL, .10, .45, 2.0))
        d.box((G[0], G[1], -depth_), (G[2], G[3], -.1), xray(SHOAL, .22, 0, 1), ed, .045)
        for s in (0, 1):                                    # strata ticks on the two visible faces
            for i in range(36):
                a = i / 36; z = -.35 - ((i * 7) % 11) / 11 * 2.5
                d.path([(G[0] + 18 * a, G[1] - .01, z), (G[0] + 18 * a + .35, G[1] - .01, z)] if s == 0 else [(G[2] + .01, G[1] + 16 * a, z), (G[2] + .01, G[1] + 16 * a + .35, z)], .012, line(INK, .5))
    else:
        d.box((G[0], G[1], -depth_), (G[2], G[3], -.1), xray(RED, .05, 0, 1), ed, .045); t = -24; H = depth_ - .1
        while t < 20:
            for lo, hi, f in ((G[0], G[2], lambda q, z: (q, G[1], z)), (G[1], G[3], lambda q, z: (G[2], q, z))):
                a, b = max(lo, t), min(hi, t + H)
                if b > a: d.path([f(a, -depth_ + (a - t)), f(b, -depth_ + (b - t))], .020, line(RED, .85))
            t += .8
    d.done(); return g

def vault(name, parent=None):
    """The bank: a strongroom, its round door (a group of its own, hung on the left) and the wheel."""
    body, door, wheel = Group(name, parent), Group(name + ".door", parent), None
    d = Pen(body); steel, rim, thin = xray(STEEL, .07, .75, 1.7), line(INK, .95), line(INK, .42)
    d.lathe([(3.1, 0), (3.1, 5.2)], (0, 0, 0), "y", xray(SHOAL, .10, .5, 2)); d.lathe([(3.7, -.1), (3.7, .7)], (0, 0, 0), "y", steel); d.lathe([(3.1, -.1), (3.7, -.1)], (0, 0, 0), "y", xray(STEEL, .16, 0, 1))
    for y in (0, .7, 1.8, 2.9, 4.0, 5.2): d.ring((0, y, 0), 3.1, .020, thin)
    for rr in (3.1, 3.4, 3.7): d.ring((0, -.1, 0), rr, .030, rim)
    for k in range(5):
        for j in range(5):
            x, z = -1.9 + j * .76, -1.9 + k * .76
            d.box((x, 5.0, z), (x + .68, 5.18, z + .68), xray(STEEL, .14, .2, 2), thin, .012); d.ball((x + .34, 4.97, z + .34), .05, steel)
    d.done(); e = Pen(door)                                 # the hinge is the door's origin; closed, the disc sits at +x 3.1
    e.lathe([(.01, 0), (2.95, 0), (3.05, .12), (3.05, .75), (2.75, .85), (2.75, 1.15), (.01, 1.15)], (3.1, 0, 0), "y", steel)
    for y, rr in ((0, 2.95), (.12, 3.05), (.75, 3.05), (1.15, 2.75), (1.15, 1.9), (0, 1.5)): e.ring((3.1, y, 0), rr, .026, rim)
    for k in range(12):
        a = 2 * math.pi * k / 12; e.path([(3.1 + 1.0 * math.cos(a), .95, math.sin(a)), (3.1 + 3.3 * math.cos(a), .95, 3.3 * math.sin(a))], .10, steel); e.path([(3.1 + 1.0 * math.cos(a), .95, math.sin(a)), (3.1 + 3.3 * math.cos(a), .95, 3.3 * math.sin(a))], .012, thin)
    e.done(); wheel = Group(name + ".wheel", door); w = Pen(wheel); wheel.put((3.1, -.5, 0))
    for k in range(5): a = 2 * math.pi * k / 5; w.path([(0, 0, 0), (1.15 * math.cos(a), 0, 1.15 * math.sin(a))], .07, steel); w.path([(0, 0, 0), (1.15 * math.cos(a), 0, 1.15 * math.sin(a))], .014, rim); w.ball((1.15 * math.cos(a), 0, 1.15 * math.sin(a)), .13, steel)
    w.ring((0, 0, 0), 1.15, .08, steel); w.ring((0, 0, 0), 1.15, .018, rim); w.ball((0, 0, 0), .26, steel); w.done()
    return body, door, wheel

def key(name, parent=None):
    g = Group(name, parent); k = Pen(g); km, kl = xray(INK, .20, .8, 1.3), line(INK, .95)
    k.ring((0, 0, 0), .62, .13, km); k.ring((0, 0, 0), .62, .02, kl); k.path([(.72, 0, 0), (3.0, 0, 0)], .11, km); k.path([(.72, 0, .11), (3.0, 0, .11)], .014, kl); k.path([(.72, 0, -.11), (3.0, 0, -.11)], .014, kl)
    for x, h in ((2.25, .5), (2.5, .36), (2.75, .56)): k.soft((x - .09, -.08, -h), (x + .09, .08, 0), km, .03)
    k.ring((.95, 0, 0), .05, .14, km, "y", 20); k.done(); return g

# ---------- time ----------
def clamp(v, a=0.0, b=1.0): return max(a, min(b, v))
def mix(a, b, k): return a + (b - a) * k
def out(x): x = clamp(x); return 1 - (1 - x) ** 4
def io(x): x = clamp(x); return x * x * x * (x * (6 * x - 15) + 10)
def on(t, a, d=.45, f=out): return f((t - a) / d)
def span(t, a, b, i=.4, o=.4): return on(t, a, i) * (1 - on(t, b - o, o, io))         # fades in at a, gone by b

class Path:
    """Camera keys (t, (x, y, z), distance, azimuth, elevation). Monotone cubic, so it never overshoots; distance moves by ratio."""
    def __init__(self, keys):
        self.t = [k[0] for k in keys]; self.v = [[*k[1], math.log(k[2]), k[3], k[4]] for k in keys]; n = len(keys); self.m = []
        for c in range(6):
            s = [(self.v[i + 1][c] - self.v[i][c]) / (self.t[i + 1] - self.t[i]) for i in range(n - 1)]
            m = [0.0] + [0.0 if s[i - 1] * s[i] <= 0 else 2 * s[i - 1] * s[i] / (s[i - 1] + s[i]) for i in range(1, n - 1)] + [0.0]
            self.m.append(m)
    def at(self, t):
        t = clamp(t, self.t[0], self.t[-1]); i = 0
        while i < len(self.t) - 2 and t > self.t[i + 1]: i += 1
        h = self.t[i + 1] - self.t[i]; u = (t - self.t[i]) / h; r = []
        for c in range(6):
            a, b, m0, m1 = self.v[i][c], self.v[i + 1][c], self.m[c][i] * h, self.m[c][i + 1] * h
            r.append((2 * u ** 3 - 3 * u ** 2 + 1) * a + (u ** 3 - 2 * u ** 2 + u) * m0 + (-2 * u ** 3 + 3 * u ** 2) * b + (u ** 3 - u ** 2) * m1)
        return r[:3], math.exp(r[3]), r[4], r[5]
