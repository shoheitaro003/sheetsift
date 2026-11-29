# Writes tests/fixtures/center-across-cases.xlsx with openpyxl (pip install openpyxl).
# Each row of the "Cases" sheet is one Center Across Selection case for the tests
# of the post "Read Excel Center Across Selection labels in SheetJS". Run once;
# the file is committed.
import os
import openpyxl
from openpyxl.styles import Alignment, Font
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
across = Alignment(horizontal="centerContinuous")

wb = openpyxl.Workbook()
ws = wb.active
ws.title = "Cases"
# (row, {column letter: value or None}, centered columns)
CASES = [
    (1, {"A": "Two", "C": "Labels"}, "ABCD"),     # A1:B1 and C1:D1
    (2, {"A": "Stops"}, "ABD"),                  # A2:B2; C2 is not centered
    (3, {"B": "Left"}, "ABC"),                   # B3:C3; empty A3 is not covered
    (4, {"A": "Merge", "C": "M"}, "ABCD"),       # A4:B4; C4:D4 is merged
    (5, {"A": "Alone", "B": "x"}, "AB"),         # nothing: B5 has a value
    (6, {"A": "Kept", "C": "Wide"}, "ABCDEF"),   # A6:A6 merged already; C6:F6
    (7, {"A": 2026}, "AB"),                      # A7:B7: a number label
    (8, {"A": "Tall"}, "AB"),                    # nothing: A8 is merged down to A9
]
for row, values, centered in CASES:
    for col in centered:
        ws[f"{col}{row}"].alignment = across
    for col, value in values.items():
        ws[f"{col}{row}"] = value
ws.merge_cells("C4:D4")
ws.merge_cells("A6:B6")
ws.merge_cells("A8:A9")
ws["A1"].font = Font(bold=True)  # another centered format: bold and centered across
ws["A1"].alignment = across

# A second sheet whose name needs escaping in XML, written before "Cases" in the workbook.
pl = wb.create_sheet("P&L", 0)
pl["A1"] = "Total"
pl["A1"].alignment = across
pl["B1"].alignment = across
pl["A2"] = 1
pl["B2"] = 2
wb.save(os.path.join(root, "tests", "fixtures", "center-across-cases.xlsx"))
