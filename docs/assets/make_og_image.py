"""Erzeugt docs/assets/og-image.png (1200x630) fuer LinkedIn „Im Fokus" + GitHub Social Preview.

Stil: Ermittlungsakte (Papier, Schreibmaschine, roter Stempel) — bewusst hell,
um sich von den dunklen Karten der anderen Projekte abzuheben.
Aufruf: python make_og_image.py og-image.png   (Fonts: Lora, Nimbus Mono PS)
"""
import random
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1200, 630
SS = 2
w, h = W * SS, H * SS
random.seed(7)  # reproduzierbares Papierkorn

LORA = "/usr/share/fonts/truetype/google-fonts/Lora-Variable.ttf"
MONO = "/usr/share/fonts/opentype/urw-base35/NimbusMonoPS-Regular.otf"
MONO_B = "/usr/share/fonts/opentype/urw-base35/NimbusMonoPS-Bold.otf"

INK = (38, 30, 22)
INK_SOFT = (92, 76, 58)
RED = (170, 38, 30)


def font(path, size, variation=None):
    fnt = ImageFont.truetype(path, size * SS)
    if variation:
        fnt.set_variation_by_name(variation)
    return fnt


# --- Papier: warmer Grundton, Korn, leichte Vignette ---
paper = Image.new("RGB", (w, h), (241, 232, 212))
noise = Image.effect_noise((w, h), 18).convert("L")
paper = Image.composite(Image.new("RGB", (w, h), (226, 214, 188)), paper,
                        noise.point(lambda v: 60 if v > 150 else 0))
vig = Image.new("L", (w, h), 0)
ImageDraw.Draw(vig).ellipse([-w * 0.15, -h * 0.25, w * 1.15, h * 1.25], fill=255)
vig = vig.filter(ImageFilter.GaussianBlur(120 * SS))
paper = Image.composite(paper, Image.new("RGB", (w, h), (205, 188, 155)), vig)
img = paper.convert("RGBA")
d = ImageDraw.Draw(img)

LEFT = 92 * SS

# --- Aktenreiter oben links ---
tab_font = font(MONO_B, 22)
tab_txt = "AKTE Nr. 001"
l, t, r, b = d.textbbox((0, 0), tab_txt, font=tab_font)
tw, th = r - l + 40 * SS, b - t + 22 * SS
d.rounded_rectangle([LEFT, 58 * SS, LEFT + tw, 58 * SS + th], radius=6 * SS,
                    fill=(176, 138, 84))
d.text((LEFT + 20 * SS - l, 58 * SS + 11 * SS - t), tab_txt, font=tab_font, fill=(250, 243, 228))

# Formularzeile mit Linie
form = font(MONO, 22)
d.text((LEFT + tw + 26 * SS, 66 * SS), "Gegenstand: Verhör eines Dokuments", font=form, fill=INK_SOFT)
d.line([(LEFT, 128 * SS), (w - LEFT, 128 * SS)], fill=(150, 125, 92), width=2 * SS)

# --- Headline ---
h1 = font(LORA, 104, "Bold")
d.text((LEFT - 4 * SS, 160 * SS), "KI verhört KI.", font=h1, fill=INK)

# --- Untertitel in Schreibmaschine ---
sub = font(MONO, 30)
d.text((LEFT, 318 * SS), "Ein Detektiv-Agent befragt deine Dokumente,", font=sub, fill=INK)
d.text((LEFT, 360 * SS), "bis die Lücken in der Aussage sichtbar werden.", font=sub, fill=INK)

# --- Fusszeile ---
d.line([(LEFT, 470 * SS), (w - LEFT, 470 * SS)], fill=(150, 125, 92), width=SS)
foot = font(MONO_B, 23)
d.text((LEFT, 492 * SS), "Detektiv-Agenten-Orchestrator", font=foot, fill=INK)
foot2 = font(MONO, 21)
d.text((LEFT, 530 * SS), "Electron · LangChain · Ollama · ChromaDB · Claude / GPT",
       font=foot2, fill=INK_SOFT)

# --- Roter Stempel, leicht gedreht, mit Abrieb ---
st_font = font(MONO_B, 40)
st_txt = "IN ERMITTLUNG"
l, t, r, b = d.textbbox((0, 0), st_txt, font=st_font)
sw, sh = r - l + 56 * SS, b - t + 40 * SS
stamp = Image.new("RGBA", (sw + 20 * SS, sh + 20 * SS), (0, 0, 0, 0))
sd = ImageDraw.Draw(stamp)
sd.rounded_rectangle([10 * SS, 10 * SS, 10 * SS + sw, 10 * SS + sh], radius=8 * SS,
                     outline=RED + (255,), width=6 * SS)
sd.text((10 * SS + 28 * SS - l, 10 * SS + 20 * SS - t), st_txt, font=st_font, fill=RED + (255,))
# Abrieb: zufaellige Fehlstellen in der Tinte
alpha = stamp.split()[3]
wear = Image.new("L", stamp.size, 255)
wd = ImageDraw.Draw(wear)
for _ in range(550):
    x, y = random.randrange(stamp.size[0]), random.randrange(stamp.size[1])
    rad = random.randint(1, 4) * SS
    wd.ellipse([x - rad, y - rad, x + rad, y + rad], fill=random.randint(0, 120))
alpha = Image.composite(alpha, Image.new("L", stamp.size, 0), wear.filter(ImageFilter.GaussianBlur(SS)))
stamp.putalpha(alpha.point(lambda v: int(v * 0.85)))
stamp = stamp.rotate(11, expand=True, resample=Image.BICUBIC)
img.alpha_composite(stamp, (w - stamp.size[0] - 62 * SS, 30 * SS))

out = img.convert("RGB").resize((W, H), Image.LANCZOS)
out.save(sys.argv[1], "PNG", optimize=True)
print("ok", out.size)
