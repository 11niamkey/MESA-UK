# Guida al Lancio di MESA UK (in Italiano)

Questa cartella (`C:\Users\Niamkey\Desktop\MESA-UK`) è una versione **100% separata e indipendente** di MESA dedicata al **Regno Unito (UK)**:
- Interfaccia predefinita in **Inglese (`EN`)**
- Valuta in **Sterline (`£` / GBP)**
- Solo indirizzi e postcode britannici (es. *London, SW1A 1AA*, *Manchester, M1 1AE*, ecc.)
- **Catalogo pulito e vuoto**: zero piatti italiani o finti — pronto per registrare e approvare i primi cuochi reali del Regno Unito, con una schermata di lancio accogliente nella Home!
- **Database completamente separato da MESA Italia**: nessuna possibilità di mescolare i dati di Pordenone con quelli del Regno Unito.

---

## 3 Passi per metterlo online su `mesa-uk.web.app`

### Passo 1 — Crea un nuovo progetto Firebase gratuito per MESA UK
1. Vai su https://console.firebase.google.com/ e clicca **Aggiungi progetto** → chiamalo ad esempio **`mesa-uk`**.
2. Nel progetto `mesa-uk` attiva:
   - **Authentication** → abilita *Email/Password* e *Google*.
   - **Firestore Database** → crea il database in regione `europe-west2` (Londra).
   - **Hosting** → attiva il sito (es. `mesa-uk.web.app`).
3. Vai in **Impostazioni progetto → Le tue app → App Web (`</>`)**, copia i dati di configurazione e incollali nel file **`firebase-applet-config.json`** dentro questa cartella `MESA-UK`.

### Passo 2 — Crea un nuovo repository GitHub `MESA-UK`
1. Su GitHub crea un nuovo repository vuoto chiamato `MESA-UK`.
2. Dal terminale dentro `C:\Users\Niamkey\Desktop\MESA-UK` collega il repository e invia il codice:
   ```powershell
   git remote add origin https://github.com/11niamkey/MESA-UK.git
   git push -u origin main
   ```

### Passo 3 — Pubblica online
- Puoi pubblicare direttamente con `firebase deploy --only hosting,firestore:rules` (dopo aver fatto `npm run build`), oppure collegare GitHub Actions esattamente come su MESA Italia.

---

### Promemoria Normativo UK per i Cuochi Indipendenti
Anche in Inghilterra **MESA UK** opera esclusivamente come **piattaforma tecnologica intermediaria** (nessuna responsabilità sulla preparazione, qualità o consegna del cibo). I cuochi indipendenti che operano da casa nel Regno Unito devono provvedere autonomamente a:
- **Local Council Food Business Registration** (registrazione gratuita presso il proprio comune UK almeno 28 giorni prima di iniziare),
- **Food Hygiene Level 2** (attestato di igiene alimentare),
- Dichiarazione dei **14 allergeni UK FSA** (inclusa Natasha's Law).
