from docx import Document
from docx.shared import Pt
from docx.enum.text import WD_ALIGN_PARAGRAPH

path = r"C:\Users\gilwa\Downloads\PROJETO EDITOR EM MASSA\MAPA_Gestao_da_Qualidade_Preenchido.docx"
doc = Document(path)

references = [
    "ISHIKAWA, Kaoru. What is total quality control? The Japanese way. Englewood Cliffs: Prentice-Hall, 1985.",
    "PALADINI, Edson Pacheco. Gestão da qualidade: teoria e prática. 5. ed. São Paulo: Atlas, 2024.",
    "BRAGA, Raelly Atena de Cerqueira et al. Aplicação da metodologia DMAIC na análise do indicador OTIF em uma indústria metal mecânica. Brazilian Journal of Production Engineering, v. 9, n. 3, 2023. DOI: https://doi.org/10.47456/bjpe.v9i3.41022.",
    "UNICESUMAR. Material didático da disciplina Gestão da Qualidade. Maringá: UniCesumar, [s.d.]. Disponibilizado no ambiente virtual da instituição.",
]

target = next(p for p in doc.paragraphs if "Material didático da disciplina" in p.text)
target.clear()
for i, ref in enumerate(references):
    if i:
        target.add_run().add_break()
    target.add_run(ref)
target.alignment = WD_ALIGN_PARAGRAPH.LEFT
target.paragraph_format.line_spacing = 1.5
target.paragraph_format.space_after = Pt(0)
for run in target.runs:
    run.font.name = "Arial"
    run.font.size = Pt(12)

doc.save(path)
print(path)
