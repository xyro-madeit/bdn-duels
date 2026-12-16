// Parkour pillar design: the profiles that turn a tall parkour platform into a column
// (a capital under the platform top, a fluted shaft, and a moulded base at the lava line).
//
// The game runs in the browser, so this program doesn't run in-game: it draws the design (curves, flutes, sizes)
// and writes it as data that src/world/pillars.js turns into meshes for every platform, whatever its size.
//
//   g++ -O2 -std=c++17 -o /tmp/pillar_design tools/pillar/pillar_design.cpp
//   /tmp/pillar_design > src/world/maps/pillar_design.json
//
// Units are metres. A profile point is [out, dy]: `out` is how far the surface sits outside the shaft (0 = the shaft's
// face, INSET = flush with the platform's edge), `dy` how far along the piece (capital: down from the platform top's
// underside; base: up from the floor).
#include <cmath>
#include <cstdio>
#include <vector>
#include <stdexcept>

struct P { double out, dy; };
using Profile = std::vector<P>;

const double PI = 3.14159265358979323846;
const double CAP = 0.32;    // the platform's own top slab (keeps its studded colour)
const double INSET = 0.16;  // the shaft sits this far in from the platform's edge
const double OUTLINE = 0.05;  // black outline thickness around every piece

// straight run from a to b (b included, a not: the previous piece ends on it)
void line(Profile& p, P a, P b, int n) { for (int i = 1; i <= n; i++) { double t = double(i) / n; p.push_back({ a.out + (b.out - a.out) * t, a.dy + (b.dy - a.dy) * t }); } }
// cubic Bezier from a to d with handles b, c
void bezier(Profile& p, P a, P b, P c, P d, int n) {
  for (int i = 1; i <= n; i++) {
    double t = double(i) / n, u = 1 - t;
    p.push_back({ u * u * u * a.out + 3 * u * u * t * b.out + 3 * u * t * t * c.out + t * t * t * d.out,
                  u * u * u * a.dy + 3 * u * u * t * b.dy + 3 * u * t * t * c.dy + t * t * t * d.dy });
  }
}
// a bead (half-round) bulging `r` out from `base`, from dy0 to dy0 + 2r
void bead(Profile& p, double base, double dy0, double r, int n) {
  for (int i = 1; i <= n; i++) { double a = PI * i / n; p.push_back({ base + r * std::sin(a), dy0 + r - r * std::cos(a) }); }
}

// capital, from the top slab's underside downwards: abacus block, echinus (a convex ovolo curving in to the shaft),
// a fillet, then an astragal bead where the shaft starts
Profile capital() {
  Profile p; P a{ INSET - 0.025, 0 };
  p.push_back(a);
  P b{ INSET - 0.025, 0.11 }; line(p, a, b, 1);                                   // abacus
  P c{ 0.035, 0.34 }; bezier(p, b, { INSET - 0.025, 0.25 }, { 0.09, 0.34 }, c, 7); // echinus (ovolo)
  P d{ 0.035, 0.38 }; line(p, c, d, 1);                                            // fillet
  P e{ 0.0, 0.38 }; line(p, d, e, 1);
  bead(p, 0.0, 0.38, 0.032, 5);                                                    // astragal
  P f = p.back(); line(p, f, { 0.0, 0.5 }, 1);
  return p;
}
// base, from the floor upwards: a square plinth (mostly under the lava), a big torus, a concave scotia, a fillet
Profile base() {
  Profile p; P a{ INSET, 0 };
  p.push_back(a);
  P b{ INSET, 0.5 }; line(p, a, b, 1);                                             // plinth
  P c{ 0.10, 0.5 }; line(p, b, c, 1);                                             // step in to the torus
  bead(p, c.out, c.dy, 0.05, 6);                                                   // torus (half-round)
  P d = p.back(); P e{ 0.03, 0.78 }; bezier(p, d, { 0.03, d.dy + 0.02 }, { 0.02, 0.74 }, e, 5); // scotia (concave)
  line(p, e, { 0.03, 0.82 }, 1); line(p, { 0.03, 0.82 }, { 0.0, 0.84 }, 1);        // fillet into the shaft
  return p;
}

// one flute's cross-section, as a depth factor (0 = the shaft's face, 1 = full depth) across its width:
// an elliptical groove with softened lips
std::vector<double> flute(int n) {
  std::vector<double> d;
  for (int i = 0; i <= n; i++) { double u = double(i) / n * 2 - 1; double e = std::sqrt(std::max(0.0, 1 - u * u)); d.push_back(std::pow(e, 0.8)); }
  return d;
}

void check(const Profile& p, const char* name) {
  for (size_t i = 1; i < p.size(); i++) if (p[i].dy < p[i - 1].dy - 1e-9) throw std::runtime_error(std::string(name) + ": dy must not go back");
  for (auto& q : p) if (q.out < -1e-9 || q.out > INSET + 1e-9) throw std::runtime_error(std::string(name) + ": out leaves 0..INSET");
}
void print(const char* key, const Profile& p) {
  std::printf("  \"%s\": [", key);
  for (size_t i = 0; i < p.size(); i++) std::printf("%s[%.4f, %.4f]", i ? ", " : "", p[i].out, p[i].dy);
  std::printf("],\n");
}

int main() {
  Profile cp = capital(), bs = base();
  check(cp, "capital"); check(bs, "base");
  std::vector<double> fl = flute(8);
  std::printf("{\n  \"generatedBy\": \"tools/pillar/pillar_design.cpp\",\n");
  std::printf("  \"cap\": %.3f,\n  \"inset\": %.3f,\n  \"outline\": %.3f,\n", CAP, INSET, OUTLINE);
  std::printf("  \"minHeight\": 2.2,\n  \"stone\": \"#ece6d8\",\n  \"tint\": 0.35,\n");
  print("capital", cp); print("base", bs);
  std::printf("  \"flute\": { \"spacing\": 0.4, \"width\": 0.24, \"depth\": 0.055, \"corner\": 0.14, \"shape\": [");
  for (size_t i = 0; i < fl.size(); i++) std::printf("%s%.4f", i ? ", " : "", fl[i]);
  std::printf("] }\n}\n");
  return 0;
}
