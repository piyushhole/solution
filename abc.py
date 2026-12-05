#!/usr/bin/env python3
"""Create a six-slide AskAnon proposal deck in editable PowerPoint shapes.

The deck uses native PowerPoint text, shapes, and connectors for easy editing
in Apple Keynote. Presenter scripts are embedded in each slide's Notes page.
"""
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE, MSO_CONNECTOR
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.dml import MSO_LINE_DASH_STYLE
from pptx.oxml.xmlchemy import OxmlElement
from pptx.oxml.ns import qn
from pathlib import Path

OUT = Path('/mnt/data/askanon_college_problem_solution.pptx')

# 16:9 widescreen canvas
SW, SH = 13.333333, 7.5

# Street-cyber palette
BG = '111111'
YELLOW = 'EFFE00'
CYAN = '00E5FF'
WHITE = 'FFFFFF'
GRAY = 'A1A1AA'
CARD = '191C20'
CARD_ALT = '20252A'
DARK = '090B0D'
LINE = '30383E'
MUTED = '68727A'

HEAD = 'Avenir Next'
BODY = 'Helvetica Neue'


def rgb(hex_color: str) -> RGBColor:
    return RGBColor.from_string(hex_color)


def set_shape_fill(shape, color: str, transparency: int = 0):
    shape.fill.solid()
    shape.fill.fore_color.rgb = rgb(color)
    if transparency:
        shape.fill.transparency = transparency


def set_shape_line(shape, color: str = LINE, width: float = 1.0, transparency: int = 0):
    shape.line.color.rgb = rgb(color)
    shape.line.width = Pt(width)
    if transparency:
        shape.line.transparency = transparency


def rect(slide, x, y, w, h, fill=CARD, line=LINE, radius=True, lw=1.0):
    kind = MSO_SHAPE.ROUNDED_RECTANGLE if radius else MSO_SHAPE.RECTANGLE
    sh = slide.shapes.add_shape(kind, Inches(x), Inches(y), Inches(w), Inches(h))
    set_shape_fill(sh, fill)
    if line is None:
        sh.line.fill.background()
    else:
        set_shape_line(sh, line, lw)
    return sh


def line(slide, x1, y1, x2, y2, color=LINE, width=1.0, dash=None):
    sh = slide.shapes.add_connector(MSO_CONNECTOR.STRAIGHT,
                                    Inches(x1), Inches(y1), Inches(x2), Inches(y2))
    sh.line.color.rgb = rgb(color)
    sh.line.width = Pt(width)
    if dash is not None:
        sh.line.dash_style = dash
    return sh


def text(slide, value, x, y, w, h, size=16, color=WHITE, font=BODY,
         bold=False, italic=False, align=PP_ALIGN.LEFT,
         valign=MSO_ANCHOR.TOP, margin=0.0, fit=False,
         char_spacing=None):
    box = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = box.text_frame
    tf.clear()
    tf.word_wrap = True
    tf.margin_left = Inches(margin)
    tf.margin_right = Inches(margin)
    tf.margin_top = Inches(margin)
    tf.margin_bottom = Inches(margin)
    tf.vertical_anchor = valign
    p = tf.paragraphs[0]
    p.alignment = align
    p.space_before = Pt(0)
    p.space_after = Pt(0)
    p.font.name = font
    p.font.size = Pt(size)
    p.font.bold = bold
    p.font.italic = italic
    p.font.color.rgb = rgb(color)
    # Add as a run so the chosen typeface is explicitly stored in the file.
    run = p.add_run()
    run.text = value
    run.font.name = font
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.italic = italic
    run.font.color.rgb = rgb(color)
    if char_spacing is not None:
        rPr = run._r.get_or_add_rPr()
        spc = OxmlElement('a:spc')
        spc.set('val', str(int(char_spacing * 100)))
        rPr.append(spc)
    if fit:
        tf.fit_text(font_family=font, max_size=size)
    return box


def circle(slide, x, y, d, fill=CARD_ALT, line_color=CYAN, lw=1.0):
    sh = slide.shapes.add_shape(MSO_SHAPE.OVAL, Inches(x), Inches(y), Inches(d), Inches(d))
    set_shape_fill(sh, fill)
    if line_color is None:
        sh.line.fill.background()
    else:
        set_shape_line(sh, line_color, lw)
    return sh


def triangle(slide, cx, cy, size=0.14, color=CYAN, rotation=90):
    sh = slide.shapes.add_shape(MSO_SHAPE.ISOSCELES_TRIANGLE,
                                Inches(cx-size/2), Inches(cy-size/2),
                                Inches(size), Inches(size))
    sh.rotation = rotation
    set_shape_fill(sh, color)
    sh.line.fill.background()
    return sh


def add_global_frame(slide, number: int, section: str):
    slide.background.fill.solid()
    slide.background.fill.fore_color.rgb = rgb(BG)
    # Persistent far-left acid bar.
    bar = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, Inches(0.085), Inches(SH))
    set_shape_fill(bar, YELLOW)
    bar.line.fill.background()
    # Subtle layout divider / technical guide.
    line(slide, 4.28, 0.58, 4.28, 6.9, LINE, 0.7)
    # Footer metadata and progress ticks.
    text(slide, 'ASKANON  /  CLASSROOM SIGNAL', 0.72, 7.08, 3.3, 0.18,
         8.5, MUTED, BODY, bold=True, char_spacing=0.8)
    text(slide, f'{number:02d}  /  06', 11.92, 7.05, 0.78, 0.2,
         8.5, GRAY, BODY, bold=True, align=PP_ALIGN.RIGHT)
    for i in range(6):
        fill = YELLOW if i == number - 1 else '343A3F'
        r = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE,
                                   Inches(10.78 + i*0.17), Inches(7.12),
                                   Inches(0.11), Inches(0.035))
        set_shape_fill(r, fill)
        r.line.fill.background()


def add_left_header(slide, kicker, headline, headline_size=32, headline_h=2.5):
    text(slide, kicker.upper(), 0.72, 0.72, 3.3, 0.28,
         10, CYAN, BODY, bold=True, char_spacing=1.2)
    text(slide, headline, 0.72, 1.42, 3.26, headline_h,
         headline_size, WHITE, HEAD, bold=True)
    # Short acid underline anchors the headline.
    r = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE,
                               Inches(0.72), Inches(1.25), Inches(0.56), Inches(0.045))
    set_shape_fill(r, YELLOW)
    r.line.fill.background()


def add_bullet(slide, y, value, w=3.25, size=13.2):
    circle(slide, 0.76, y+0.08, 0.10, YELLOW, None)
    text(slide, value, 0.98, y, w-0.25, 0.56, size, GRAY, BODY)


def add_student(slide, cx, cy, badge_color, idx):
    # Stylized student pictogram: head + shoulders, with a question badge.
    head_d = 0.31
    circle(slide, cx-head_d/2, cy-0.38, head_d, '273038', CYAN if idx % 3 else YELLOW, 1.0)
    body = slide.shapes.add_shape(MSO_SHAPE.ARC,
                                  Inches(cx-0.28), Inches(cy-0.04), Inches(0.56), Inches(0.34))
    body.fill.background()
    body.line.color.rgb = rgb('69757D')
    body.line.width = Pt(1.6)
    body.adjustments[0] = 0.25
    circle(slide, cx+0.12, cy-0.33, 0.23, badge_color, None)
    text(slide, '?', cx+0.12, cy-0.335, 0.23, 0.21, 10, BG, HEAD, bold=True,
         align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)


def add_qr_mark(slide, x, y, cell=0.075, n=13):
    """Draw a decorative QR-style matrix (demo visual, not a scannable code)."""
    size = cell*n
    rect(slide, x-0.09, y-0.09, size+0.18, size+0.18, DARK, CYAN, radius=False, lw=0.8)
    # Deterministic matrix with three finder-style squares.
    matrix = [[((r*7 + c*11 + r*c*3) % 9) in (0, 1, 3, 6) for c in range(n)] for r in range(n)]
    def finder(r0, c0):
        for rr in range(5):
            for cc in range(5):
                edge = rr in (0, 4) or cc in (0, 4)
                center = rr in (2,) and cc in (2,)
                matrix[r0+rr][c0+cc] = edge or center
    finder(0, 0); finder(0, n-5); finder(n-5, 0)
    for r in range(n):
        for c in range(n):
            if matrix[r][c]:
                sq = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE,
                    Inches(x+c*cell), Inches(y+r*cell), Inches(cell*0.86), Inches(cell*0.86))
                set_shape_fill(sq, CYAN if (r+c) % 7 == 0 else WHITE)
                sq.line.fill.background()


def add_arrow(slide, x1, y1, x2, y2, color=CYAN, width=1.7, rotation=90):
    line(slide, x1, y1, x2, y2, color, width)
    triangle(slide, x2, y2, 0.16, color, rotation)


# Approx. 550 words total; natural paced narration for a 3.5–4.5 minute recording.
NOTES = [
    "Picture a room with sixty students listening to a difficult lecture. The professor asks, “Any questions?” The room stays silent. But silence does not mean everyone understands. In reality, perhaps half the class has lost the thread. They may worry that their question sounds basic, that classmates will judge them, or that they will interrupt the lecture. AskAnon is a small classroom intervention designed for that exact moment. It gives students a low-friction way to surface confusion without having to raise a hand or identify themselves publicly.",
    "This is the silent doubt problem. One missed definition or calculation can make the next ten minutes difficult to follow. A student who is confused may stop taking useful notes, avoid asking for help, and quietly disengage. The professor sees attentive faces and has little evidence that the explanation did not land. By the time the misunderstanding becomes visible, several connected ideas may already have been taught. The issue is not a lack of student ability or faculty effort. It is a missing feedback channel during the lecture, when a short clarification could still help everyone.",
    "AskAnon adds that feedback channel without changing the way a professor presents. A persistent QR code sits in the same corner of the lecture slides. Students scan it once in their phone browser; there is no app to install. They can submit a question anonymously to classmates or upvote a doubt that someone has already shared. That second option matters: students with the same confusion can reinforce one question instead of creating a long stream of duplicates. The professor sees which concept is blocking the most people, while individual students remain anonymous to their peers.",
    "The flow is intentionally simple. First, a student scans the code and either drops a doubt or supports an existing one. Second, when a question reaches five upvotes, AskAnon sends a subtle notification to the professor’s screen. The threshold helps separate an isolated question from a shared point of confusion. Third, the professor can pause for a two-minute reset: restate the idea, show one quick example, or check one step with the class. The aim is not to interrupt every few seconds. It is to create a timely pause when the room is telling us it needs one.",
    "The proposal is designed to be practical for a college pilot. The student-facing experience can run as a lightweight web app on a free tier, so the initial software budget target is zero rupees. A two-week rollout gives time to build and test the minimum version, brief faculty, and pilot it in two courses before expanding. A college-email token can help limit spam. The key privacy distinction is that questions are anonymous to other students; any abuse-review trail should be access-restricted, disclosed clearly, and retained only under college policy. This keeps moderation possible without turning ordinary questions into public identities.",
    "The outcomes shown here are targets for a pilot, not claims of results already measured. We would test whether students ask more questions, whether fewer lecture minutes are lost to unresolved confusion, and whether faculty get a clearer signal about what the class understands. The three headline measures give the pilot a memorable direction: aim for three times as many questions, no lecture hours lost to silent confusion, and complete visibility into faculty-facing doubts. Baseline and post-pilot surveys, question counts, and short faculty interviews can tell us what actually changed. The simple promise is this: every doubt gets a channel, and every lecture gets better feedback."
]


def build_deck():
    prs = Presentation()
    prs.slide_width = Inches(SW)
    prs.slide_height = Inches(SH)
    prs.core_properties.title = 'AskAnon — My Practical Solution to a College Problem'
    prs.core_properties.subject = 'A classroom feedback channel for anonymous student doubts'
    prs.core_properties.author = 'OpenAI'
    prs.core_properties.keywords = 'AskAnon, college, classroom, anonymous doubts, presentation'

    blank = prs.slide_layouts[6]

    # SLIDE 1 — Hook & context
    s = prs.slides.add_slide(blank)
    add_global_frame(s, 1, 'HOOK')
    add_left_header(s, 'Classroom Innovation Proposal', '60 Students.\n0 Hands Raised.', 33, 2.15)
    text(s, "Fixing the ‘Silent Doubt’ problem with AskAnon", 0.74, 4.02, 3.1, 1.15,
         15, GRAY, BODY)
    text(s, 'ONE ROOM. MANY UNASKED QUESTIONS.', 4.72, 0.79, 5.1, 0.25,
         9.5, CYAN, BODY, bold=True, char_spacing=1.15)
    # Right-side frame
    rect(s, 4.62, 1.32, 8.0, 5.35, CARD, LINE, radius=True, lw=0.9)
    text(s, 'LECTURE  /  01', 4.95, 1.62, 1.7, 0.22, 9, GRAY, BODY, bold=True, char_spacing=0.8)
    text(s, 'LIVE CLASSROOM SIGNAL', 10.0, 1.62, 2.25, 0.22, 9, YELLOW, BODY,
         bold=True, align=PP_ALIGN.RIGHT, char_spacing=0.8)
    line(s, 4.95, 1.98, 12.28, 1.98, LINE, 0.8)
    # 3 x 4 student icon grid
    xs = [5.7, 7.7, 9.7, 11.7]
    ys = [3.0, 4.28, 5.56]
    idx = 0
    for yy in ys:
        for xx in xs:
            add_student(s, xx, yy, YELLOW if idx % 3 == 0 else CYAN, idx)
            idx += 1
    text(s, '12 STUDENTS SHOWN  /  QUESTIONS LEFT UNSPOKEN',
         5.0, 6.25, 7.25, 0.2, 8.5, MUTED, BODY, bold=True,
         align=PP_ALIGN.CENTER, char_spacing=0.5)

    # SLIDE 2 — Problem & impact
    s = prs.slides.add_slide(blank)
    add_global_frame(s, 2, 'PROBLEM')
    add_left_header(s, 'The Problem', 'Fear of Judgment\nBreaks the Lecture', 30.5, 2.1)
    add_bullet(s, 4.02, 'Social anxiety stops questions', size=12.8)
    add_bullet(s, 4.72, '1 missed concept ruins 40 mins', size=12.8)
    add_bullet(s, 5.42, 'Professors teach blind', size=12.8)
    text(s, 'THE SILENCE CASCADE', 4.72, 0.82, 3.5, 0.22,
         9.5, CYAN, BODY, bold=True, char_spacing=1.1)
    # Descending staircase cards
    steps = [
        (4.72, 1.72, '01', 'MISS 1 CONCEPT', 'A small gap opens'),
        (7.35, 2.86, '02', 'STAY QUIET', 'The gap compounds'),
        (9.98, 4.00, '03', 'ZONE OUT', 'Learning disengages'),
    ]
    for i, (x, y, no, title, sub) in enumerate(steps):
        rect(s, x, y, 2.35, 1.12, CARD_ALT if i % 2 == 0 else CARD, LINE, True, 0.9)
        text(s, no, x+0.18, y+0.14, 0.42, 0.2, 9, CYAN, BODY, bold=True)
        text(s, title, x+0.18, y+0.42, 2.0, 0.28, 13.2, WHITE, HEAD, bold=True)
        text(s, sub, x+0.18, y+0.78, 2.05, 0.18, 9, GRAY, BODY)
        # acid step cap
        cap = s.shapes.add_shape(MSO_SHAPE.RECTANGLE,
                                 Inches(x), Inches(y), Inches(2.35), Inches(0.035))
        set_shape_fill(cap, YELLOW if i == 0 else CYAN)
        cap.line.fill.background()
    add_arrow(s, 7.13, 2.55, 7.32, 2.78, CYAN, 1.5, 135)
    add_arrow(s, 9.76, 3.69, 9.95, 3.92, CYAN, 1.5, 135)
    text(s, 'ONE UNASKED QUESTION CAN BECOME A ROOM-WIDE GAP',
         5.1, 5.65, 7.3, 0.3, 10, YELLOW, BODY, bold=True,
         align=PP_ALIGN.CENTER, char_spacing=0.5)

    # SLIDE 3 — Core idea
    s = prs.slides.add_slide(blank)
    add_global_frame(s, 3, 'SOLUTION')
    add_left_header(s, 'The Solution', 'Meet AskAnon:\nScan, Ask, Upvote', 30.5, 2.1)
    add_bullet(s, 4.00, '1 corner QR code', size=13.0)
    add_bullet(s, 4.67, '100% anonymous, no app', size=13.0)
    add_bullet(s, 5.34, 'Crowd-filtered doubts', size=13.0)
    text(s, 'A LOW-FRICTION FEEDBACK LAYER', 4.62, 0.78, 4.2, 0.22,
         9.5, CYAN, BODY, bold=True, char_spacing=1.0)
    # Lecture slide mockup
    rect(s, 4.62, 1.24, 4.45, 5.45, CARD, LINE, True, 0.9)
    rect(s, 4.85, 1.48, 4.0, 0.47, '242B31', None, False)
    text(s, 'TODAY’S LECTURE', 5.06, 1.61, 2.1, 0.2, 9, CYAN, BODY, bold=True, char_spacing=0.8)
    text(s, 'Concept  /  Step-by-step derivation', 5.02, 2.25, 3.45, 0.45,
         14, WHITE, HEAD, bold=True)
    # Presentation lines
    for yy, ww in [(3.00, 3.36), (3.34, 2.92), (3.68, 3.18), (4.02, 2.48)]:
        rect(s, 5.03, yy, ww, 0.07, '495159', None, False)
    text(s, 'STUCK? ASK HERE', 5.02, 4.56, 1.85, 0.2, 8.5, GRAY, BODY, bold=True, char_spacing=0.6)
    add_qr_mark(s, 5.10, 4.98, cell=0.075, n=13)
    text(s, 'SCAN ONCE', 6.55, 5.10, 1.55, 0.25, 11, YELLOW, HEAD, bold=True)
    text(s, 'NO APP  /  BROWSER ONLY', 6.55, 5.43, 1.7, 0.3, 8.5, CYAN, BODY, bold=True)
    # Phone UI mockup
    rect(s, 9.38, 1.52, 3.02, 5.0, '080A0C', '59636A', True, 1.2)
    rect(s, 9.55, 1.76, 2.68, 4.5, '171B1F', None, True)
    rect(s, 10.42, 1.86, 0.94, 0.08, '343B41', None, True)
    text(s, 'ASKANON', 9.78, 2.17, 1.6, 0.25, 11, CYAN, HEAD, bold=True, char_spacing=0.8)
    text(s, 'ANONYMOUS  ·  LIVE', 9.78, 2.48, 2.15, 0.2, 8, GRAY, BODY, bold=True)
    line(s, 9.78, 2.83, 12.02, 2.83, LINE, 0.8)
    text(s, 'TOP DOUBT', 9.78, 3.10, 1.2, 0.18, 8, YELLOW, BODY, bold=True, char_spacing=0.7)
    rect(s, 9.76, 3.42, 2.25, 1.23, '242A30', LINE, True, 0.7)
    text(s, '“Can you re-explain step 3?”', 9.95, 3.65, 1.86, 0.62,
         12.4, WHITE, BODY, bold=True)
    # Upvote row
    rect(s, 9.76, 4.87, 2.25, 0.62, '1B2930', '1A8795', True, 0.8)
    triangle(s, 10.05, 5.18, 0.19, CYAN, 0)
    text(s, '6 UPVOTES', 10.28, 5.06, 1.45, 0.22, 10.5, CYAN, BODY, bold=True)
    text(s, 'Shared by the room', 9.78, 5.75, 1.8, 0.18, 8.5, GRAY, BODY)

    # SLIDE 4 — How it works
    s = prs.slides.add_slide(blank)
    add_global_frame(s, 4, 'PROCESS')
    add_left_header(s, 'How It Works', 'From Silent Confusion\nto Instant Clarity', 29.5, 2.2)
    text(s, 'A SIMPLE THREE-STEP LOOP', 4.62, 0.82, 3.6, 0.22,
         9.5, CYAN, BODY, bold=True, char_spacing=1.0)
    cards = [
        (4.62, '01', 'DROP OR\nUPVOTE', 'Scan once. Add a doubt\nor support one already posted.'),
        (7.47, '02', 'HIT 5\nUPVOTES', 'A subtle ping lets the\nprofessor know.'),
        (10.32, '03', '2-MIN\nRESET', 'Pause. Reframe. Check\nthat the room is with you.'),
    ]
    for i, (x, no, title, detail) in enumerate(cards):
        rect(s, x, 2.10, 2.32, 3.35, CARD_ALT if i == 1 else CARD, LINE, True, 0.9)
        # small top accent
        cap = s.shapes.add_shape(MSO_SHAPE.RECTANGLE,
                                 Inches(x), Inches(2.10), Inches(2.32), Inches(0.045))
        set_shape_fill(cap, YELLOW if i == 2 else CYAN)
        cap.line.fill.background()
        circle(s, x+0.22, 2.42, 0.52, '102B31', CYAN, 1.0)
        text(s, no, x+0.22, 2.55, 0.52, 0.18, 10, CYAN, BODY, bold=True,
             align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)
        text(s, title, x+0.22, 3.22, 1.9, 0.82, 19, WHITE, HEAD, bold=True)
        line(s, x+0.22, 4.26, x+2.03, 4.26, LINE, 0.8)
        text(s, detail, x+0.22, 4.52, 1.9, 0.72, 10.8, GRAY, BODY)
    add_arrow(s, 7.12, 3.75, 7.40, 3.75, CYAN, 1.6, 90)
    add_arrow(s, 9.97, 3.75, 10.25, 3.75, CYAN, 1.6, 90)
    text(s, 'THE PROFESSOR DECIDES WHEN TO PAUSE',
         5.0, 5.93, 7.1, 0.24, 9.5, YELLOW, BODY, bold=True,
         align=PP_ALIGN.CENTER, char_spacing=0.7)

    # SLIDE 5 — Feasibility & safeguards
    s = prs.slides.add_slide(blank)
    add_global_frame(s, 5, 'IMPLEMENTATION')
    add_left_header(s, 'Practical Implementation', 'Zero Budget.\nLive in Two Weeks.', 31, 2.1)
    text(s, 'LIGHTWEIGHT PILOT. CLEAR GUARDRAILS.', 4.62, 0.82, 4.8, 0.22,
         9.5, CYAN, BODY, bold=True, char_spacing=1.0)
    # Feasibility cards
    card_data = [
        (4.62, 'COST', '₹0', 'Free-tier web app\nNo student app install'),
        (7.31, 'ROLLOUT', '2 WEEKS', '2-course pilot\nThen campus-wide'),
        (10.00, 'ANTI-SPAM', 'EMAIL TOKEN', 'Anonymous to peers\nRestricted abuse review'),
    ]
    for i, (x, label, big, body) in enumerate(card_data):
        rect(s, x, 2.02, 2.38, 3.76, CARD_ALT if i == 1 else CARD, LINE, True, 0.9)
        cap = s.shapes.add_shape(MSO_SHAPE.RECTANGLE,
                                 Inches(x), Inches(2.02), Inches(2.38), Inches(0.06))
        set_shape_fill(cap, CYAN)
        cap.line.fill.background()
        text(s, label, x+0.22, 2.39, 1.95, 0.22, 9, GRAY, BODY, bold=True, char_spacing=1.1)
        big_size = 23 if i != 2 else 15.2
        text(s, big, x+0.22, 3.03, 1.98, 0.58, big_size, YELLOW, HEAD, bold=True)
        line(s, x+0.22, 3.92, x+2.12, 3.92, LINE, 0.8)
        text(s, body, x+0.22, 4.25, 1.92, 0.78, 11.2, WHITE, BODY)
    text(s, 'PRIVACY BY DESIGN: disclose the audit policy; restrict access and retention.',
         4.75, 6.15, 7.35, 0.22, 9.2, GRAY, BODY, italic=True, align=PP_ALIGN.CENTER)

    # SLIDE 6 — Impact & close
    s = prs.slides.add_slide(blank)
    add_global_frame(s, 6, 'IMPACT')
    add_left_header(s, 'Expected Impact', 'Every Doubt Heard.\nEvery Lecture Smarter.', 29.5, 2.25)
    text(s, 'MAKE CONFUSION VISIBLE — WHILE THERE IS TIME TO FIX IT.',
         0.74, 4.16, 3.15, 0.9, 13.2, GRAY, BODY)
    text(s, 'PILOT TARGETS', 4.62, 0.82, 2.4, 0.22,
         9.5, CYAN, BODY, bold=True, char_spacing=1.1)
    metrics = [
        (4.62, '3×', 'More Questions', 'QUESTION VOLUME'),
        (7.31, '0', 'Wasted Hours', 'TIME LOST TO SILENCE'),
        (10.00, '100%', 'Faculty Clarity', 'CLASSROOM SIGNAL'),
    ]
    for i, (x, number, label, foot) in enumerate(metrics):
        rect(s, x, 2.05, 2.38, 3.85, CARD_ALT if i == 1 else CARD, LINE, True, 0.9)
        # cyan ring / marker
        circle(s, x+0.22, 2.35, 0.15, CYAN, None)
        text(s, number, x+0.20, 3.02, 1.98, 0.83,
             37 if i != 2 else 31, YELLOW, HEAD, bold=True)
        text(s, label, x+0.22, 4.14, 1.98, 0.48, 15, WHITE, HEAD, bold=True)
        line(s, x+0.22, 4.92, x+2.12, 4.92, LINE, 0.8)
        text(s, foot, x+0.22, 5.19, 1.95, 0.24, 8.2, GRAY, BODY, bold=True, char_spacing=0.45)
    text(s, 'ASPIRATIONAL PILOT METRICS  /  VERIFY WITH BASELINE + POST-PILOT DATA',
         4.75, 6.22, 7.25, 0.22, 8.8, MUTED, BODY, bold=True,
         align=PP_ALIGN.CENTER, char_spacing=0.35)

    # Presenter notes for every slide.
    assert len(NOTES) == 6
    for slide, note in zip(prs.slides, NOTES):
        slide.notes_slide.notes_text_frame.text = note

    prs.save(OUT)
    return OUT


if __name__ == '__main__':
    path = build_deck()
    print(f'Created: {path}')
    print(f'Slides: 6 | Notes words: {sum(len(n.split()) for n in NOTES)}')
