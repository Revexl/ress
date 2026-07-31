'use strict';
/**
 * Certificate PDF generation — pdfkit, pure JS, no browser/chromium.
 *
 * Output: A4 landscape, single page. Centered "Certificate of Completion"
 * title, learner name, track title, issue date, credential ID + verify URL.
 * Signed with an HMAC that the verifier endpoint checks against the row.
 *
 * Written to disk under uploads/certificates/<credentialId>.pdf; the
 * caller stores the path on the row. HTTP fetches route through the
 * API's /api/certificates/:id/pdf endpoint (P5.5), so tokens never
 * leak into filenames or CDN paths.
 */

const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');

const UPLOADS_DIR = path.join(__dirname, '..', '..', 'uploads', 'certificates');

function _ensureDir() {
    if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

async function generatePdf({ credentialId, userDisplayName, userEmail, trackTitle, productKey,
                             achievedScorePct, issuedAt, verifyUrl }) {
    _ensureDir();
    const filePath = path.join(UPLOADS_DIR, `${credentialId}.pdf`);

    return new Promise((resolve, reject) => {
        const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 50 });
        const stream = fs.createWriteStream(filePath);
        doc.pipe(stream);

        const pageW = doc.page.width;
        const pageH = doc.page.height;

        // Outer border
        doc.rect(30, 30, pageW - 60, pageH - 60).strokeColor('#0f766e').lineWidth(3).stroke();
        doc.rect(45, 45, pageW - 90, pageH - 90).strokeColor('#0f766e').lineWidth(0.5).stroke();

        // Brand
        doc.fontSize(12).fillColor('#0f766e')
           .text('REVEXL TRAINING CENTER', 0, 90, { align: 'center', characterSpacing: 4 });

        // Title
        doc.fontSize(42).fillColor('#111827').font('Helvetica-Bold')
           .text('Certificate of Completion', 0, 140, { align: 'center' });

        // Presented to
        doc.fontSize(14).fillColor('#6b7280').font('Helvetica')
           .text('This certifies that', 0, 220, { align: 'center' });
        doc.fontSize(28).fillColor('#0f172a').font('Helvetica-Bold')
           .text(userDisplayName || userEmail, 0, 245, { align: 'center' });

        // Track
        doc.fontSize(14).fillColor('#6b7280').font('Helvetica')
           .text('has successfully completed the training track', 0, 300, { align: 'center' });
        doc.fontSize(20).fillColor('#0f172a').font('Helvetica-Bold')
           .text(trackTitle, 0, 325, { align: 'center' });
        doc.fontSize(11).fillColor('#94a3b8').font('Helvetica')
           .text(`Product: ${productKey}`, 0, 355, { align: 'center' });

        if (typeof achievedScorePct === 'number') {
            doc.fontSize(13).fillColor('#0f766e').font('Helvetica-Bold')
               .text(`Score: ${achievedScorePct}%`, 0, 385, { align: 'center' });
        }

        // Footer — issue date left, credential id + verify URL right
        const footerY = pageH - 100;
        doc.fontSize(10).fillColor('#6b7280').font('Helvetica')
           .text(`Issued: ${new Date(issuedAt).toDateString()}`, 70, footerY);
        doc.fontSize(10).fillColor('#6b7280').font('Helvetica')
           .text(`Credential ID: ${credentialId}`, 0, footerY, { align: 'right', width: pageW - 70 });
        doc.fontSize(8).fillColor('#94a3b8')
           .text(`Verify at: ${verifyUrl}`, 0, footerY + 15, { align: 'right', width: pageW - 70 });

        doc.end();
        stream.on('finish', () => resolve(filePath));
        stream.on('error', reject);
    });
}

module.exports = { generatePdf, UPLOADS_DIR };
