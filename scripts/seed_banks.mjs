
import admin from 'firebase-admin';
import { readFileSync } from 'fs';
import path from 'path';

/**
 * Script de Sembrado para Directorio Bancario (América y Europa)
 * ------------------------------------------------------------
 * Este script utiliza Firebase Admin SDK para poblar la colección 'banks_directory'.
 */

// --- CONFIGURACIÓN DE FIREBASE ---
// Asegúrate de tener el archivo serviceAccountKey.json en la misma carpeta que este script.
// Si no lo tienes, puedes generarlo en la consola de Firebase: Configuración > Cuentas de servicio > Generar nueva clave privada.
const serviceAccountPath = path.resolve('serviceAccountKey.json');

try {
    const serviceAccount = JSON.parse(readFileSync(serviceAccountPath, 'utf8'));
    admin.initializeApp({
        credential: admin.credential.cert(serviceAccount)
    });
} catch (error) {
    console.error("❌ ERROR: No se encontró serviceAccountKey.json en /scripts/.");
    console.error("Por favor, descarga tu clave de Firebase Admin SDK y guárdala como 'serviceAccountKey.json' para continuar.");
    process.exit(1);
}

const db = admin.firestore();

// --- UTILIDADES ---
const getContrastYIQ = (hexcolor) => {
    hexcolor = hexcolor.replace("#", "");
    const r = parseInt(hexcolor.substr(0, 2), 16);
    const g = parseInt(hexcolor.substr(2, 2), 16);
    const b = parseInt(hexcolor.substr(4, 2), 16);
    const yiq = ((r * 299) + (g * 587) + (b * 114)) / 1000;
    return (yiq >= 128) ? '#000000' : '#FFFFFF';
};

// --- DATA: 50 BANCOS ---
const banks = [
    // REPÚBLICA DOMINICANA
    { name: 'Banreservas', country: 'DO', region: 'America', brand_color: '#005696', domain: 'banreservas.com' },
    { name: 'Banco Popular', country: 'DO', region: 'America', brand_color: '#004b8d', domain: 'popularenlinea.com' },
    { name: 'Banco BHD', country: 'DO', region: 'America', brand_color: '#008752', domain: 'bhd.com.do' },
    { name: 'Scotiabank', country: 'DO', region: 'America', brand_color: '#ed1c24', domain: 'scotiabank.com.do' },
    { name: 'Banco Santa Cruz', country: 'DO', region: 'America', brand_color: '#004a99', domain: 'bsc.com.do' },
    { name: 'APAP', country: 'DO', region: 'America', brand_color: '#004b8d', domain: 'apap.com.do' },
    { name: 'Asociación Cibao', country: 'DO', region: 'America', brand_color: '#00529b', domain: 'acap.com.do' },
    { name: 'Banco Promerica', country: 'DO', region: 'America', brand_color: '#005294', domain: 'promerica.com.do' },
    { name: 'Banco Lopez de Haro', country: 'DO', region: 'America', brand_color: '#a41e35', domain: 'blh.com.do' },
    { name: 'Banco Vimenca', country: 'DO', region: 'America', brand_color: '#fec208', domain: 'vimenca.com' },

    // PARAGUAY
    { name: 'Itaú Paraguay', country: 'PY', region: 'America', brand_color: '#ec7000', domain: 'itau.com.py' },
    { name: 'Sudameris', country: 'PY', region: 'America', brand_color: '#0a4d9a', domain: 'sudameris.com.py' },
    { name: 'Banco Atlas', country: 'PY', region: 'America', brand_color: '#e30613', domain: 'bancoatlas.com.py' },
    { name: 'Continental', country: 'PY', region: 'America', brand_color: '#004b8d', domain: 'bancontinental.com.py' },
    { name: 'GNB Paraguay', country: 'PY', region: 'America', brand_color: '#a41e35', domain: 'bancognb.com.py' },
    { name: 'Basa', country: 'PY', region: 'America', brand_color: '#000000', domain: 'bancobasa.com.py' },
    { name: 'Vision Banco', country: 'PY', region: 'America', brand_color: '#00529b', domain: 'visionbanco.com' },
    { name: 'Banco Familiar', country: 'PY', region: 'America', brand_color: '#e30613', domain: 'familiar.com.py' },
    { name: 'Regional', country: 'PY', region: 'America', brand_color: '#00529b', domain: 'regional.com.py' },
    { name: 'Bancop', country: 'PY', region: 'America', brand_color: '#008752', domain: 'bancop.com.py' },

    // USA
    { name: 'Chase Bank', country: 'US', region: 'America', brand_color: '#117aca', domain: 'chase.com' },
    { name: 'Bank of America', country: 'US', region: 'America', brand_color: '#012169', domain: 'bankofamerica.com' },
    { name: 'Wells Fargo', country: 'US', region: 'America', brand_color: '#d71e28', domain: 'wellsfargo.com' },
    { name: 'Citibank', country: 'US', region: 'America', brand_color: '#003b70', domain: 'citi.com' },
    { name: 'Goldman Sachs', country: 'US', region: 'America', brand_color: '#729fcf', domain: 'goldmansachs.com' },
    { name: 'Morgan Stanley', country: 'US', region: 'America', brand_color: '#002c5f', domain: 'morganstanley.com' },
    { name: 'Capital One', country: 'US', region: 'America', brand_color: '#00355f', domain: 'capitalone.com' },
    { name: 'U.S. Bank', country: 'US', region: 'America', brand_color: '#0c2044', domain: 'usbank.com' },
    { name: 'PNC Bank', country: 'US', region: 'America', brand_color: '#f48024', domain: 'pnc.com' },
    { name: 'TD Bank', country: 'US', region: 'America', brand_color: '#008a00', domain: 'tdbank.com' },

    // ESPAÑA & EUROPA
    { name: 'Santander', country: 'ES', region: 'Europe', brand_color: '#ec0000', domain: 'santander.com' },
    { name: 'BBVA', country: 'ES', region: 'Europe', brand_color: '#004481', domain: 'bbva.com' },
    { name: 'CaixaBank', country: 'ES', region: 'Europe', brand_color: '#00adef', domain: 'caixabank.es' },
    { name: 'Banco Sabadell', country: 'ES', region: 'Europe', brand_color: '#005ab0', domain: 'bancosabadell.com' },
    { name: 'Bankinter', country: 'ES', region: 'Europe', brand_color: '#ff8200', domain: 'bankinter.com' },
    { name: 'Revolut', country: 'GB', region: 'Europe', brand_color: '#000000', domain: 'revolut.com' },
    { name: 'N26', country: 'DE', region: 'Europe', brand_color: '#36a191', domain: 'n26.com' },
    { name: 'HSBC', country: 'GB', region: 'Europe', brand_color: '#db0011', domain: 'hsbc.com' },
    { name: 'Deutsche Bank', country: 'DE', region: 'Europe', brand_color: '#0018a8', domain: 'db.com' },
    { name: 'ING', country: 'NL', region: 'Europe', brand_color: '#ff6200', domain: 'ing.com' },
    { name: 'BNP Paribas', country: 'FR', region: 'Europe', brand_color: '#00965e', domain: 'bnpparibas.com' },
    { name: 'Societe Generale', country: 'FR', region: 'Europe', brand_color: '#e41c1c', domain: 'societegenerale.com' },
    { name: 'Barclays', country: 'GB', region: 'Europe', brand_color: '#00adef', domain: 'barclays.com' },
    { name: 'UBS', country: 'CH', region: 'Europe', brand_color: '#000000', domain: 'ubs.com' },
    { name: 'Standard Chartered', country: 'GB', region: 'Europe', brand_color: '#00a4e4', domain: 'sc.com' },
    { name: 'Abanca', country: 'ES', region: 'Europe', brand_color: '#007bc0', domain: 'abanca.com' },
    { name: 'Kutxabank', country: 'ES', region: 'Europe', brand_color: '#000000', domain: 'kutxabank.es' },
    { name: 'Unicaja', country: 'ES', region: 'Europe', brand_color: '#008c4e', domain: 'unicajabanco.es' },
    { name: 'Ibercaja', country: 'ES', region: 'Europe', brand_color: '#e1001a', domain: 'ibercaja.es' },
    { name: 'Credit Suisse', country: 'CH', region: 'Europe', brand_color: '#000000', domain: 'credit-suisse.com' }
].map(bank => ({
    ...bank,
    text_color: getContrastYIQ(bank.brand_color),
    logo_url: `https://logo.clearbit.com/${bank.domain}`,
    id: bank.name.toLowerCase().replace(/\s+/g, '_')
}));

// --- EJECUCIÓN ---
async function seedBanks() {
    console.log('🚀 Iniciando sembrado de directorio bancario...');
    const batch = db.batch();
    const collectionRef = db.collection('banks_directory');

    let addedCount = 0;
    let skippedCount = 0;

    for (const bank of banks) {
        const docRef = collectionRef.doc(bank.id);
        const existing = await docRef.get();

        if (!existing.exists) {
            // Campos finales según requerimiento
            const bankData = {
                name: bank.name,
                country: bank.country,
                region: bank.region,
                brand_color: bank.brand_color,
                text_color: bank.text_color,
                logo_url: bank.logo_url,
                createdAt: admin.firestore.FieldValue.serverTimestamp()
            };

            batch.set(docRef, bankData);
            addedCount++;
        } else {
            skippedCount++;
        }
    }

    if (addedCount > 0) {
        await batch.commit();
        console.log(`✅ ¡Éxito! Se agregaron ${addedCount} bancos nuevos.`);
    } else {
        console.log('ℹ️ No se agregaron bancos nuevos (ya existen).');
    }

    console.log(`📊 Total procesados: ${banks.length} | Agregados: ${addedCount} | Omitidos: ${skippedCount}`);
    process.exit(0);
}

seedBanks().catch(err => {
    console.error('❌ Error fatal:', err);
    process.exit(1);
});
