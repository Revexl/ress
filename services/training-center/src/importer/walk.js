'use strict';
/**
 * walk.js — parse the shape both Ancorh and AegisMM training sites use:
 *
 *   <root>/
 *     README.md                       ← the manual overview (becomes track description)
 *     module_N_<slug>/
 *       README.md                     ← module overview (title from first H1)
 *       N_M_<slug>.md                 ← lesson file, ordered by N.M
 *     module_M_<slug>/
 *       ...
 *
 * Returns a plain data model — no DB writes. Import CLI feeds it into
 * upsert helpers.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function _firstH1(md) {
    const m = md.match(/^#\s+(.+?)\s*$/m);
    return m ? m[1].trim() : null;
}

function _sha256(s) {
    return crypto.createHash('sha256').update(s, 'utf-8').digest('hex');
}

function walkTrainingRoot(rootDir) {
    if (!fs.existsSync(rootDir)) throw new Error(`Training root not found: ${rootDir}`);

    // Track from the root README (single track per import today; a future
    // enhancement is track-per-subdir for multi-track sites like Ancorh's
    // track_* subtrees under exams/).
    const rootReadmePath = path.join(rootDir, 'README.md');
    const rootReadme = fs.existsSync(rootReadmePath) ? fs.readFileSync(rootReadmePath, 'utf-8') : '';
    const trackTitle = _firstH1(rootReadme) || path.basename(rootDir);

    const moduleDirs = fs.readdirSync(rootDir)
        .filter(d => /^module_\d+_/.test(d) && fs.statSync(path.join(rootDir, d)).isDirectory())
        .map(d => {
            const num = parseInt(d.match(/^module_(\d+)_/)[1], 10);
            return { dir: d, orderIndex: num };
        })
        .sort((a, b) => a.orderIndex - b.orderIndex);

    const modules = moduleDirs.map(({ dir, orderIndex }) => {
        const modPath = path.join(rootDir, dir);
        const modReadmePath = path.join(modPath, 'README.md');
        const modReadme = fs.existsSync(modReadmePath) ? fs.readFileSync(modReadmePath, 'utf-8') : '';
        const modTitle = _firstH1(modReadme) || dir;

        const lessons = fs.readdirSync(modPath)
            .filter(f => /^\d+_\d+_.+\.md$/.test(f))
            .map(f => {
                const [_, mNum, lNum] = f.match(/^(\d+)_(\d+)_/);
                const abs = path.join(modPath, f);
                const md = fs.readFileSync(abs, 'utf-8');
                return {
                    slug:        f.replace(/\.md$/, ''),
                    title:       _firstH1(md) || `Lesson ${mNum}.${lNum}`,
                    markdown:    md,
                    orderIndex:  parseInt(mNum, 10) * 1000 + parseInt(lNum, 10),  // stable global ordering
                    sourcePath:  path.relative(rootDir, abs).replace(/\\/g, '/'),
                    contentHash: _sha256(md),
                };
            })
            .sort((a, b) => a.orderIndex - b.orderIndex);

        return {
            slug:        dir,
            title:       modTitle,
            description: modReadme,
            orderIndex,
            lessons,
        };
    });

    return {
        track: { title: trackTitle, description: rootReadme },
        modules,
    };
}

module.exports = { walkTrainingRoot };
