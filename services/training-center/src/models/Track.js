'use strict';
/**
 * Track / Module / Lesson query helpers. Thin wrappers over pg — same
 * pattern as portal/src/models/PortalUser. Return plain objects, not
 * ORM proxies.
 */

const db = require('../db');
const products = require('@ress/products');

function _rowToTrack(row) {
    if (!row) return null;
    const productMeta = products.get(row.product_key);
    return {
        id:              row.id,
        productKey:      row.product_key,
        productName:     productMeta?.displayName || row.product_key,
        slug:            row.slug,
        title:           row.title,
        description:     row.description,
        passingScorePct: row.passing_score_pct,
        estimatedHours:  row.estimated_hours,
        isPublished:     row.is_published,
        orderIndex:      row.order_index,
        moduleCount:     row.module_count != null ? Number(row.module_count) : undefined,
        lessonCount:     row.lesson_count != null ? Number(row.lesson_count) : undefined,
    };
}

async function listPublished() {
    const r = await db.query(`
        SELECT t.*,
               (SELECT COUNT(*) FROM modules m WHERE m.track_id = t.id) AS module_count,
               (SELECT COUNT(*) FROM lessons l
                  JOIN modules m ON m.id = l.module_id
                  WHERE m.track_id = t.id) AS lesson_count
        FROM tracks t
        WHERE t.is_published = TRUE
        ORDER BY t.product_key, t.order_index, t.title
    `);
    return r.rows.map(_rowToTrack);
}

async function findById(id) {
    const r = await db.query(`
        SELECT t.*,
               (SELECT COUNT(*) FROM modules m WHERE m.track_id = t.id) AS module_count,
               (SELECT COUNT(*) FROM lessons l
                  JOIN modules m ON m.id = l.module_id
                  WHERE m.track_id = t.id) AS lesson_count
        FROM tracks t WHERE t.id = $1
    `, [id]);
    return _rowToTrack(r.rows[0]);
}

async function listModulesForTrack(trackId) {
    const r = await db.query(`
        SELECT m.*,
               (SELECT COUNT(*) FROM lessons l WHERE l.module_id = m.id) AS lesson_count
        FROM modules m
        WHERE m.track_id = $1
        ORDER BY m.order_index, m.title
    `, [trackId]);
    return r.rows.map(row => ({
        id:          row.id,
        trackId:     row.track_id,
        slug:        row.slug,
        title:       row.title,
        description: row.description,
        orderIndex:  row.order_index,
        lessonCount: Number(row.lesson_count),
    }));
}

async function listLessonsForModule(moduleId, { includeContent = false } = {}) {
    // For lesson list views we skip the markdown/html blobs — they can be
    // large and the list only needs titles + progress markers. `includeContent`
    // exists for the detail-view / prev-next navigation case.
    const cols = includeContent
        ? 'id, module_id, slug, title, markdown, rendered_html, est_minutes, order_index'
        : 'id, module_id, slug, title, est_minutes, order_index';
    const r = await db.query(
        `SELECT ${cols} FROM lessons WHERE module_id = $1 ORDER BY order_index, title`,
        [moduleId]
    );
    return r.rows.map(row => ({
        id:           row.id,
        moduleId:     row.module_id,
        slug:         row.slug,
        title:        row.title,
        estMinutes:   row.est_minutes,
        orderIndex:   row.order_index,
        markdown:     row.markdown,
        renderedHtml: row.rendered_html,
    }));
}

async function findLessonById(id) {
    const r = await db.query(
        `SELECT id, module_id, slug, title, markdown, rendered_html, est_minutes, order_index
         FROM lessons WHERE id = $1`,
        [id]
    );
    const row = r.rows[0];
    if (!row) return null;
    return {
        id:           row.id,
        moduleId:     row.module_id,
        slug:         row.slug,
        title:        row.title,
        estMinutes:   row.est_minutes,
        orderIndex:   row.order_index,
        markdown:     row.markdown,
        renderedHtml: row.rendered_html,
    };
}

module.exports = {
    listPublished, findById,
    listModulesForTrack, listLessonsForModule, findLessonById,
};
