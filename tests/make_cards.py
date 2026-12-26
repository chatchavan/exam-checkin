# /// script
# dependencies = ["zxing-cpp", "pillow", "numpy"]
# ///
"""Made-up student cards: photos for the tests (tests/cards/) and a sheet for the
tutorial (sample/3-student-cards.pdf). Run `uv run tests/make_cards.py`."""
import csv
from pathlib import Path
import numpy as np, zxingcpp
from PIL import Image, ImageDraw, ImageFont, ImageFilter

OUT = Path(__file__).parent / "cards"
OUT.mkdir(exist_ok=True)
HELV = "/System/Library/Fonts/Helvetica.ttc"
font = lambda size, bold=False: ImageFont.truetype(HELV, size, index=1 if bold else 0)

def code(text, fmt, w, h):
    img = zxingcpp.create_barcode(text, fmt).to_image(scale=4)
    return Image.fromarray(np.array(img)).convert("RGB").resize((w, h), Image.NEAREST)

def front(name, sid):
    im = Image.new("RGB", (1010, 638), "#f4f4f0"); d = ImageDraw.Draw(im)
    d.rectangle((0, 0, 1010, 110), fill="#0028a5")
    d.text((40, 30), "Example University", font=font(44, True), fill="white")
    d.rectangle((40, 160, 270, 460), fill="#b8b8b8")
    d.text((310, 170), name, font=font(48, True), fill="#111")
    d.text((310, 240), "01.02.2003", font=font(34), fill="#111")
    if sid: d.text((40, 540), sid, font=font(40), fill="#111")  # bottom left, as on the real card
    d.text((310, 400), "Bachelor   valid until 28.02.2027", font=font(28), fill="#333")
    return im

def back(text, fmt, square=False):
    im = Image.new("RGB", (1010, 638), "white"); d = ImageDraw.Draw(im)
    d.rectangle((40, 40, 970, 180), outline="#888", width=2)
    im.paste(code(text, fmt, 300 if square else 780, 300 if square else 170), (355 if square else 115, 250))
    d.text((200, 560), "Card 000123", font=font(28), fill="#333")
    return im

def shot(im, angle=0, blur=0.0):
    """Card on a table, slightly turned and blurred, like a phone photo."""
    bg = Image.new("RGB", (1500, 1100), "#7b6a58")
    c = im.convert("RGBA").rotate(angle, expand=True, resample=Image.BICUBIC)
    bg.paste(c, ((1500 - c.width) // 2, (1100 - c.height) // 2), c)
    return bg.filter(ImageFilter.GaussianBlur(blur)) if blur else bg

F = zxingcpp.BarcodeFormat
for file, im in {
    "front-umlaut": shot(front("Jörg Müller-Zürcher", "21-734-105"), 2, .8),
    "front-accent": shot(front("Zoé Lefèvre", "19-222-333"), -3, 1),
    "front-no-id": shot(front("Anna Example", ""), 1, .8),
    "back-code128": shot(back("21734105", F.Code128), 4, 1),
    "back-code39": shot(back("21734105", F.Code39), -5, 1),
    "back-zoe": shot(back("19222333", F.Code39), 2, 1),
    "back-stranger": shot(back("99999999", F.Code39), 2, 1),
    "back-itf": shot(back("21734105", F.ITF), 3, .8),
    "app-qr": shot(back("21734105", F.QRCode, True), 8, 1),
}.items():
    im.save(OUT / f"{file}.png")

# ---- Tutorial sheet: everyone on the sample roster, and one person who is not ----
SAMPLE = OUT.parent.parent / "sample"
with open(SAMPLE / "1-roster.csv", encoding="utf-8") as f:
    people = [(f"{r['firstname']} {r['lastname']}", r["registration"]) for r in csv.DictReader(f)]
people.append(("Sam Stranger", "22-999-999"))
W, H, PER_PAGE = 2480, 3508, 4  # A4 at 300 dpi; the cards have the size of real ones
pages = []
for i, (name, sid) in enumerate(people):
    if i % PER_PAGE == 0:
        page = Image.new("RGB", (W, H), "white"); pages.append(page); d = ImageDraw.Draw(page)
        d.text((200, 110), "Made-up student cards for trying out Exam check-in", font=font(50, True), fill="#111")
        d.text((200, 180), "Left: front. Right: back, with the barcode to scan.", font=font(38), fill="#444")
    y = 290 + (i % PER_PAGE) * 790
    if sid == "22-999-999": d.text((200, y - 48), "This person is not on the roster:", font=font(36), fill="#a1352f")
    for x, im in ((200, front(name, sid)), (1270, back(sid.replace("-", ""), F.Code39))):
        page.paste(im, (x, y)); d.rectangle((x, y, x + 1010, y + 638), outline="#777", width=3)
pages[0].save(SAMPLE / "3-student-cards.pdf", save_all=True, append_images=pages[1:], resolution=300)
