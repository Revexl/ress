'use strict';
/**
 * upsert.js — take the parsed tree from walk.js and reconcile it into
 * Postgres. Every operation is idempotent (upsert by natural key), so
 * re-running the importer is safe. Unchanged lessons short-circuit on
 * content_hash so a re-import doesn't churn rows.
 */

const { marked } = require('marked');
const db = require('../db');

marked.setOptions({ gfm: true, breaks: false });

async function upsertTrack({ productKey, slug, title, description }) {
    const r = await db.query(
        `INSERT INTO tracks (product_key, slug, title, description, is_published)
         VALUES ($1, $2, $3, $4, TRUE)
         ON CONFLICT (product_key, slug) DO UPDATE
           SET title       = EXCLUDED.title,
               description = EXCLUDED.description,
               updated_at  = NOW()
         RETURNING id`,
        [productKey, slug, title, description || null]
    );
    return r.rows[0].id;
}

async function upsertModule({ trackId, slug, title, description, orderIndex }) {
    const r = await db.query(
        `INSERT INTO modules (track_id, slug, title, description, order_index)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (track_id, slug) DO UPDATE
           SET title       = EXCLUDED.title,
               description = EXCLUDED.description,
               order_index = EXCLUDED.order_index,
               updated_at  = NOW()
         RETURNING id`,
        [trackId, slug, title, description || null, orderIndex]
    );
    return r.rows[0].id;
}

async function upsertLesson({ moduleId, slug, title, markdown, orderIndex, sourcePath, contentHash }) {
    // Check if identical content already exists — skip the marked render
    // for unchanged lessons to make re-imports cheap.
    const existing = await db.query(
        'SELECT id, content_hash FROM lessons WHERE module_id = $1 AND slug = $2',
        [moduleId, slug]
    );
    if (existing.rows[0] && existing.rows[0].content_hash === contentHash) {
        return { id: existing.rows[0].id, changed: false };
    }

    const renderedHtml = marked.parse(markdown);
    const r = await db.query(
        `INSERT INTO lessons
           (module_id, slug, title, markdown, rendered_html, order_index, source_path, content_hash)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (module_id, slug) DO UPDATE
           SET title         = EXCLUDED.title,
               markdown      = EXCLUDED.markdown,
               rendered_html = EXCLUDED.rendered_html,
               order_index   = EXCLUDED.order_index,
               source_path   = EXCLUDED.source_path,
               content_hash  = EXCLUDED.content_hash,
               updated_at    = NOW()
         RETURNING id`,
        [moduleId, slug, title, markdown, renderedHtml, orderIndex, sourcePath, contentHash]
    );
    return { id: r.rows[0].id, changed: true };
}

async function importTree({ productKey, trackSlug, tree }) {
    const trackId = await upsertTrack({
        productKey,
        slug:        trackSlug,
        title:       tree.track.title,
        description: tree.track.description,
    });

    let modulesUpserted = 0;
    let lessonsChanged  = 0;
    let lessonsUnchanged = 0;

    for (const m of tree.modules) {
        const moduleId = await upsertModule({
            trackId,
            slug:        m.slug,
            title:       m.title,
            description: m.description,
            orderIndex:  m.orderIndex,
        });
        modulesUpserted++;
        for (const l of m.lessons) {
            const res = await upsertLesson({
                moduleId,
                slug:        l.slug,
                title:       l.title,
                markdown:    l.markdown,
                orderIndex:  l.orderIndex,
                sourcePath:  l.sourcePath,
                contentHash: l.contentHash,
            });
            if (res.changed) lessonsChanged++; else lessonsUnchanged++;
        }
    }
    return { trackId, modulesUpserted, lessonsChanged, lessonsUnchanged };
}

module.exports = { importTree, upsertTrack, upsertModule, upsertLesson };
