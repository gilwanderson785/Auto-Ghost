from docx import Document
from docx.shared import Pt, Inches
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

INPUT = r"C:\Users\gilwa\Downloads\PROJETO EDITOR EM MASSA\MAPA_Gestao_da_Qualidade_Preenchido.docx"
OUTPUT = r"C:\Users\gilwa\Downloads\PROJETO EDITOR EM MASSA\MAPA_Gestao_da_Qualidade_Preenchido.docx"

doc = Document(INPUT)

def set_cell_shading(cell, fill):
    props = cell._tc.get_or_add_tcPr()
    shading = OxmlElement("w:shd")
    shading.set(qn("w:fill"), fill)
    props.append(shading)

def set_cell_margins(cell, top=100, start=120, bottom=100, end=120):
    props = cell._tc.get_or_add_tcPr()
    margins = props.first_child_found_in("w:tcMar")
    if margins is None:
        margins = OxmlElement("w:tcMar")
        props.append(margins)
    for side, value in (("top", top), ("start", start), ("bottom", bottom), ("end", end)):
        node = margins.find(qn(f"w:{side}"))
        if node is None:
            node = OxmlElement(f"w:{side}")
            margins.append(node)
        node.set(qn("w:w"), str(value))
        node.set(qn("w:type"), "dxa")

def set_table_borders(table):
    tbl = table._tbl
    props = tbl.tblPr
    borders = props.first_child_found_in("w:tblBorders")
    if borders is None:
        borders = OxmlElement("w:tblBorders")
        props.append(borders)
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        tag = f"w:{edge}"
        el = borders.find(qn(tag))
        if el is None:
            el = OxmlElement(tag)
            borders.append(el)
        el.set(qn("w:val"), "single")
        el.set(qn("w:sz"), "6")
        el.set(qn("w:space"), "0")
        el.set(qn("w:color"), "D9D9D9")

def insert_paragraph_after(paragraph, text=""):
    new_p = OxmlElement("w:p")
    paragraph._p.addnext(new_p)
    p = paragraph._parent.add_paragraph()
    p._p.getparent().remove(p._p)
    paragraph._p.addnext(p._p)
    if text:
        p.add_run(text)
    return p

def style_body(p, bold_prefix=None):
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    p.paragraph_format.line_spacing = 1.5
    p.paragraph_format.space_after = Pt(3)
    for run in p.runs:
        run.font.name = "Arial"
        run.font.size = Pt(12)
    if bold_prefix and p.runs:
        p.runs[0].bold = True

def replace_paragraph(paragraph, lines):
    paragraph.clear()
    for i, line in enumerate(lines):
        if i:
            paragraph.add_run().add_break()
        paragraph.add_run(line)
    style_body(paragraph)

# Questão 1
placeholders = [p for p in doc.paragraphs if "Digite sua resposta" in p.text]
replace_paragraph(placeholders[0], [
    "1. Falta de manutenção nas vans — Máquina/Equipamento.",
    "2. Entregadores sem treinamento — Mão de Obra.",
    "3. Software de rotas desatualizado — Máquina/Equipamento.",
    "4. Falta de organização no carregamento das vans — Método.",
    "5. Iluminação ruim no galpão — Meio Ambiente.",
])

# Questão 2: introductory text, matrix, and conclusion.
q2 = placeholders[1]
replace_paragraph(q2, [
    "A pontuação da Matriz GUT é calculada pela multiplicação de Gravidade (G), Urgência (U) e Tendência (T): G × U × T.",
])

table = doc.add_table(rows=1, cols=5)
table.alignment = WD_TABLE_ALIGNMENT.CENTER
table.style = "Table Grid"
set_table_borders(table)
headers = ["Problema", "G", "U", "T", "Total"]
for cell, text in zip(table.rows[0].cells, headers):
    cell.text = text
    cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
    set_cell_shading(cell, "1F4E78")
    set_cell_margins(cell)
    for run in cell.paragraphs[0].runs:
        run.font.name = "Arial"
        run.font.size = Pt(10)
        run.font.bold = True
        run.font.color.rgb = __import__("docx").shared.RGBColor(255, 255, 255)
    cell.paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.CENTER

rows = [
    ("Falta de manutenção nas vans", "5", "5", "5", "125"),
    ("Entregadores sem treinamento", "4", "4", "4", "64"),
    ("Software de rotas desatualizado", "4", "4", "4", "64"),
    ("Falta de organização no carregamento", "5", "4", "5", "100"),
    ("Iluminação ruim no galpão", "3", "3", "3", "27"),
]
for row_index, values in enumerate(rows, start=1):
    cells = table.add_row().cells
    for col_index, (cell, text) in enumerate(zip(cells, values)):
        cell.text = text
        cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
        set_cell_margins(cell)
        if row_index % 2 == 0:
            set_cell_shading(cell, "F2F6FA")
        p = cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.LEFT if col_index == 0 else WD_ALIGN_PARAGRAPH.CENTER
        for run in p.runs:
            run.font.name = "Arial"
            run.font.size = Pt(10)

# Widths are deliberately wider for the problem description.
for row in table.rows:
    row.cells[0].width = Inches(3.65)
    for cell in row.cells[1:]:
        cell.width = Inches(0.55)

# Move the table immediately below the calculation paragraph instead of leaving
# it at the end of the document, where python-docx creates new tables.
q2._p.addnext(table._tbl)
conclusion = next(p for p in doc.paragraphs if p._p.getprevious() is table._tbl)
replace_paragraph(conclusion, [
    "O problema prioritário é a falta de manutenção nas vans, que obteve a maior pontuação: 5 × 5 × 5 = 125. As quebras dos veículos podem causar atrasos nas entregas e prejuízos para a empresa.",
])

# Questão 3
q3_placeholder = next(p for p in doc.paragraphs if "Digite sua resposta" in p.text)
replace_paragraph(q3_placeholder, [
    "O que (What): Fazer a manutenção preventiva das vans.",
    "Por que (Why): Para evitar quebras e atrasos nas entregas.",
    "Onde (Where): Na garagem da empresa.",
    "Quem (Who): O gerente de logística e a equipe de manutenção.",
    "Como (How): Criando um calendário de revisões e verificando os veículos regularmente.",
])

# References
ref = doc.paragraphs[51]
ref.text = "Material didático da disciplina Gestão da Qualidade, disponibilizado no ambiente virtual da instituição."
style_body(ref)

# Normalize the inserted answer paragraphs to the required template format.
for p in doc.paragraphs:
    if p.text.strip() and p.style.name not in ("Title", "Heading 1", "Heading 2"):
        for run in p.runs:
            run.font.name = "Arial"
            if run.font.size is None:
                run.font.size = Pt(12)

doc.save(OUTPUT)
print(OUTPUT)
