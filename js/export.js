/* ─── NOWMONEY — Export Module (PDF + Excel) ─── */
import { state, fmt, catById } from './store.js';
import { showToast } from './store.js';

/* ── PDF Export using jsPDF ── */
export async function exportPDF() {
    showToast('📄 Generando PDF...');
    try {
        const { jsPDF } = await import('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
        const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
        const now = new Date();
        const monthName = now.toLocaleDateString('es-DO', { month: 'long', year: 'numeric' });

        // Header
        doc.setFillColor(10, 10, 15);
        doc.rect(0, 0, 210, 40, 'F');
        doc.setTextColor(0, 212, 139);
        doc.setFontSize(22); doc.setFont('helvetica', 'bold');
        doc.text('Nowmoney', 14, 20);
        doc.setFontSize(11); doc.setFont('helvetica', 'normal');
        doc.setTextColor(200, 200, 200);
        doc.text(`${window.t('export.reportTitle')}${monthName}`, 14, 30);
        doc.text(`${window.t('export.generated')}${now.toLocaleDateString('es-DO')}`, 14, 37);

        let y = 50;
        // Summary
        const txns = state.transactions.filter(t => {
            const d = new Date(t.date);
            return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
        });
        const income = txns.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
        const expense = txns.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);

        doc.setTextColor(0, 0, 0);
        doc.setFillColor(240, 250, 245);
        doc.rect(14, y, 182, 28, 'F');
        doc.setFont('helvetica', 'bold'); doc.setFontSize(12);
        doc.text(window.t('export.monthSummary'), 20, y + 8);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
        doc.setTextColor(0, 160, 100);
        doc.text(`${window.t('export.income')}: ${fmt(income)}`, 20, y + 17);
        doc.setTextColor(220, 60, 60);
        doc.text(`${window.t('export.expense')}: ${fmt(expense)}`, 80, y + 17);
        doc.setTextColor(0, 100, 60);
        doc.text(`${window.t('export.saving')}: ${fmt(income - expense)}`, 145, y + 17);
        y += 36;

        // Transactions table
        doc.setTextColor(0, 0, 0);
        doc.setFont('helvetica', 'bold'); doc.setFontSize(11);
        doc.text(window.t('export.periodTxns'), 14, y); y += 6;
        doc.setLineWidth(0.3); doc.setDrawColor(200, 200, 200);
        doc.line(14, y, 196, y); y += 5;

        doc.setFont('helvetica', 'bold'); doc.setFontSize(9);
        doc.setTextColor(100, 100, 100);
        doc.text(window.t('export.colDate'), 14, y); doc.text(window.t('export.colDesc'), 38, y); doc.text(window.t('export.colCat'), 115, y); doc.text(window.t('export.colAmount'), 170, y);
        y += 4; doc.line(14, y, 196, y); y += 5;

        doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
        txns.sort((a, b) => new Date(b.date) - new Date(a.date)).forEach(t => {
            if (y > 270) { doc.addPage(); y = 20; }
            const dateStr = new Date(t.date).toLocaleDateString('es-DO', { day: '2-digit', month: '2-digit' });
            const cat = catById(t.category);
            doc.setTextColor(0, 0, 0);
            doc.text(dateStr, 14, y);
            doc.text((t.note || cat.label).substring(0, 35), 38, y);
            doc.text(cat.label, 115, y);
            if (t.type === 'income') doc.setTextColor(0, 160, 100); else doc.setTextColor(200, 60, 60);
            const sign = t.type === 'income' ? '+' : '-';
            doc.text(`${sign}${fmt(t.amount, t.currency)}`, 165, y, { align: 'right' });
            doc.setTextColor(230, 230, 230);
            y += 7; doc.line(14, y - 2, 196, y - 2);
        });

        // Accounts summary
        y += 8;
        doc.setTextColor(0, 0, 0);
        doc.setFont('helvetica', 'bold'); doc.setFontSize(11);
        doc.text(window.t('export.accSummary'), 14, y); y += 8;
        state.accounts.forEach(acc => {
            if (y > 275) { doc.addPage(); y = 20; }
            doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
            doc.setTextColor(60, 60, 60);
            doc.text(acc.name, 14, y);
            acc.balance >= 0 ? doc.setTextColor(0, 140, 80) : doc.setTextColor(200, 60, 60);
            doc.text(fmt(acc.balance, acc.currency), 170, y, { align: 'right' });
            y += 7;
        });

        const filename = `nowmoney_${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}.pdf`;
        doc.save(filename);
        showToast('✅ PDF descargado');
    } catch (e) {
        console.error(e);
        showToast('Error generando PDF', 'error');
    }
}

/* ── Excel Export using SheetJS ── */
export async function exportExcel() {
    showToast('📊 Generando Excel...');
    try {
        const XLSX = await import('https://cdn.sheetjs.com/xlsx-0.20.1/package/xlsx.mjs');
        const wb = XLSX.utils.book_new();

        // Transactions sheet
        const now = new Date();
        const txnsData = [[window.t('export.colDate'), window.t('export.colType'), window.t('export.colDesc'), window.t('export.colCat'), window.t('nav.accounts'), window.t('export.colAmount'), window.t('export.colCurrency')]];
        state.transactions.forEach(t => {
            const acc = state.accounts.find(a => a.id === t.accountId);
            txnsData.push([
                t.date, t.type === 'income' ? window.t('export.income') : window.t('export.expense'),
                t.note || catById(t.category).label, catById(t.category).label,
                acc?.name || '—', t.amount, t.currency,
            ]);
        });
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(txnsData), window.t('export.sheetTxn'));

        // Accounts sheet
        const accData = [[window.t('nav.accounts'), window.t('export.colType'), window.t('export.colBal'), window.t('export.colCurrency')]];
        state.accounts.forEach(a => accData.push([a.name, a.type, a.balance, a.currency]));
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(accData), window.t('export.sheetAcc'));

        // Goals sheet
        const goalsData = [[window.t('export.colGoal'), window.t('export.colTarget'), window.t('export.colSaved'), window.t('export.colPct'), window.t('export.colDue')]];
        state.goals.forEach(g => goalsData.push([g.name, g.target, g.saved, Math.round(g.saved / g.target * 100) + '%', g.deadline]));
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(goalsData), window.t('export.sheetGoals'));

        const filename = `nowmoney_${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}.xlsx`;
        XLSX.writeFile(wb, filename);
        showToast('✅ Excel descargado');
    } catch (e) {
        console.error(e);
        showToast('Error generando Excel', 'error');
    }
}
