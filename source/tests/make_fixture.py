"""INSPIRE's answer of Dec 25, 2026, retyped from the page with the fields that update.py reads."""
import json
A={'K':'Krnjaic, Gordan','R':'Rocha, Duncan','W':'Wang, Isaac R.','C':'Wagner, Carlos E.M.','M':'Carena, Marcela'}
def au(s): return [{'full_name':A.get(x,x)} for x in s.split(';')]
def j(v,a,y,t,p=True): return [dict(journal_volume=v,artid=a,year=y,journal_title=t,**({'page_start':a} if p else {}))]
D='Phys.Rev.D'
L=[(3201471,'2026-08','R',[('U. Chicago (main)','Lepton Precision Experiments as Probes of New Physics')],[{'year':2026}],None,['10.6082/efeky-m8h64']),
(3182205,'2026-07-20','R;K;Baldwin, Matthew J.',[('arXiv','Probing the Cosmic Axion Background via Axion-Photon Conversion in Filaments')],None,'2607.18372',None),
(3143474,'2026-04-09','K;R;Xiao, Huangyu',[('arXiv','Primordial Neutron Stars')],None,'2604.08651',None),
(3079126,'2025-11-05','R;W',[('Springer','Filling the gap: hunting for vector bosons at the MUonE experiment with displaced decay signature'),('arXiv','Filling the Gap: Hunting for Vector Bosons at the MUonE Experiment with Displaced Decay Signature')],j('03','190',2026,'JHEP'),'2511.03222',['10.1007/JHEP03(2026)190']),
(3076730,'2025-11-04','Allwicher, Lukas;McCullough, Matthew;Renner, Sophie;R;Smith, Benjamin',[('Springer','The price of a large electron Yukawa modification'),('arXiv','The Price of a Large Electron Yukawa Modification')],j('03','201',2026,'JHEP'),'2511.02642',['10.1007/JHEP03(2026)201']),
(2955820,'2025-07-30','Hooper, Dan;K;R;Roy, Subhojit',[('APS','Gamma rays and gravitational waves from inelastic Higgs portal dark matter'),('arXiv','Gamma-Rays and Gravitational Waves from Inelastic Higgs Portal Dark Matter')],j('113','115009',2026,D,False),'2507.22975',['10.1103/4vqv-vmxz']*2),
(2840874,'2024-10-17','Arganda, Ernesto;M;de los Rios, Martín;Perez, Andres D.;R;Sandá Seoane, Rosa M.;C',[('Springer','Machine-Learning Analysis of Radiative Decays to Dark Matter at the LHC'),('arXiv','Machine-Learning Analysis of Radiative Decays to Dark Matter at the LHC')],j('07','014',2025,'JHEP'),'2410.13799',['10.1007/JHEP07(2025)014']*2),
(2824182,'2024-08-30','K;R;W',[('APS','Discovering Dark Matter with the MUonE Experiment'),('arXiv','Discovering Dark Matter with the MUonE Experiment')],j('134','161801',2025,'Phys.Rev.Lett.',False),'2409.00170',['10.1103/PhysRevLett.134.161801']),
(2809965,'2024-07-19','K;R;Trickle, Tanner',[('Springer','The non-relativistic effective field theory of dark matter-electron interactions'),('arXiv','The Non-Relativistic Effective Field Theory Of Dark Matter-Electron Interactions')],j('03','165',2025,'JHEP'),'2407.14598',['10.1007/JHEP03(2025)165']*2),
(2724232,'2023-11-17','Cesarotti, Cari;Kahn, Yonatan;K;R;Spitz, Joshua',[('APS','New <math display="inline"><mi>μ</mi></math> forces from <math display="inline"><msub><mi>ν</mi><mi>μ</mi></msub></math> sources'),('arXiv','New $\\mu$ Forces From $\\nu_\\mu$ Sources')],j('110','055032',2024,D,False),'2311.10829',['10.1103/PhysRevD.110.055032']),
(2638386,'2023-03-02','Baum, Sebastian;M;Ou, Tong;R;Shah, Nausheen R.;C',[('Springer','Lighting up the LHC with Dark Matter'),('arXiv','Lighting up the LHC with Dark Matter')],j('11','037',2023,'JHEP'),'2303.01523',['10.1007/JHEP11(2023)037']),
(2165209,'2022-10-12','K;R;Sokolenko, Anastasia',[('APS','Freezing in vector dark matter through magnetic dipole interactions'),('arXiv','Freezing In Vector Dark Matter Through Magnetic Dipole Interactions')],j('108','035047',2023,D,False),'2210.06487',['10.1103/PhysRevD.108.035047'])]
def fixture():
    H=[]
    for i,d,a,t,p,x,o in L:
        m={'authors':au(a),'titles':[{'source':s,'title':q} for s,q in t],'earliest_date':d,'document_type':['article' if x else 'thesis']}
        if p: m['publication_info']=p
        if x: m['arxiv_eprints']=[{'value':x}]
        else: m['thesis_info']={'institutions':[{'name':'University of Chicago, ROR:024mw5h28, GRID:grid.170205.1'}],'date':'2026','degree_type':'PhD'}
        if o: m['dois']=[{'value':v} for v in o]
        H.append({'id':str(i),'metadata':m})
    return {'hits':{'hits':H,'total':len(H)}}
if __name__=='__main__': json.dump(fixture(),open('/tmp/inspire.json','w'),ensure_ascii=False)
