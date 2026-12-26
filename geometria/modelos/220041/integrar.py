"""Incorpora el diseño local de bolsa 220041 al catálogo del editor."""
import json
from pathlib import Path
ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / 'editor-troqueles/dist/assets'

def main():
    entry = {'id':'220041','name':'Bolsa con asas recortadas','category':'Con asa',
             'dims':{'L':220,'W':80,'H':280},'material':'Cartón kraft 190 g','thickness':.26,
             'engine':'bag220041','experimental':True,
             'bounds':{'L':[150,300],'W':[40,100],'H':[120,450]},
             'materialSheetMm':[700,1000], 'previewImage':'assets/model-previews/220041.svg'}
    cap = {'originalMaterialId':108,'originalThickness':.26,'observedThicknessLimits':[.26,.26],
           'verifiedThicknessRange':[.26,.26],'onlyManufacturing':True,
           'offsets':{'inner':{'L':0,'W':0,'H':0},'outer':{'L':0,'W':0,'H':0}},
           'physicalProfiles':[],'samples':[],'geometryStatus':'experimental',
           'blockedReason':'Modelo de referencia experimental. Verifica el prototipo antes de fabricar.'}
    path=OUT/'modelos.json';models=json.loads(path.read_text());models=[m for m in models if m['id']!='220041']+[entry];path.write_text(json.dumps(models,ensure_ascii=False,separators=(',',':')))
    path=OUT/'capacidades-materiales.json';caps=json.loads(path.read_text());caps['220041']=cap;path.write_text(json.dumps(caps,ensure_ascii=False,indent=2))
    (OUT/'model-previews/220041.svg').write_bytes((Path(__file__).with_name('icono.svg')).read_bytes())

if __name__=='__main__':main()
