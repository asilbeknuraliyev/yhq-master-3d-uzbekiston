# YHQ Master 3D: O‘zbekiston

O‘zbekiston Yo‘l Harakati Qoidalarini (YHQ) o‘rgatuvchi 3D haydash simulyatori (`Three.js` + `TypeScript` + `Vite`).

## Asosiy imkoniyatlar
- **50 bosqichli YHQ karyerasi** (5 bob, imtihon bosqichlari va Erkin Yurish rejimi)
- **79 ta rasmiy O‘zbekiston yo‘l belgisi** (barcha 7 guruh — mahalliy `public/signs/*.svg` vektor fayllari) va qidiruvli **YHQ Ensiklopediyasi**
- **108 ta O‘zbekiston YHQ savoli** hamda **20 savolli tezkor PRAVA imtihoni**
- **23 ta 3D `.glb` model** (`public/models/`) — 8 ta haydash avtomobili, maxsus transport, animatsiyali piyodalar, binolar, daraxtlar va ko‘cha chiroqlari
- **Realistik Ackermann fizikasi**, P-R-N-D uzatma qutisi, 3D salon ko‘rinishi, aniq piyodalar o‘tish joyi OBB tizimi va 60 FPS `InstancedMesh` optimizatsiyasi

## Ishga tushirish

```bash
npm install
npm run dev
```

Ishlab chiqarish (production) yig‘ish:

```bash
npm run build
```
