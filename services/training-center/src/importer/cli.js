'use strict';
/**
 * Content importer CLI.
 *
 *   node src/importer/cli.js --product <key> --dir <path> [--track <slug>]
 *
 * Example:
 *   node src/importer/cli.js \
 *     --product ancorh \
 *     --dir C:/ancorh/platform/docs/training \
 *     --track ancorh-full
 *
 * Idempotent — safe to re-run. Unchanged lessons short-circuit on
 * content_hash; changed ones re-render markdown and update.
 */

const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '..', '..', '..', '.env') });
require('dotenv').config({ path: path.resolve(__dirname, '..', '..', '..', '..', '..', '.env') });

const products = require('@ress/products');
const db = require('../db');
const { walkTrainingRoot } = require('./walk');
const { importTree } = require('./upsert');

function parseArgs(argv) {
    const args = {};
    for (let i = 2; i < argv.length; i++) {
        const flag = argv[i];
        if (flag.startsWith('--') && argv[i + 1] && !argv[i + 1].startsWith('--')) {
            args[flag.slice(2)] = argv[i + 1];
            i++;
        }
    }
    return args;
}

async function main() {
    const args = parseArgs(process.argv);
    if (!args.product || !args.dir) {
        console.error('Usage: node cli.js --product <key> --dir <path> [--track <slug>]');
        process.exit(1);
    }
    if (!products.has(args.product)) {
        console.error(`Unknown product '${args.product}'. Must be registered in @ress/products.`);
        process.exit(1);
    }

    const trackSlug = args.track || `${args.product}-full`;
    const absDir = path.resolve(args.dir);

    console.log(`[import] product=${args.product} dir=${absDir} track=${trackSlug}`);
    console.log(`[import] connecting to ${db._config.host}:${db._config.port}/${db._config.database}`);
    await db.ping();

    const tree = walkTrainingRoot(absDir);
    console.log(`[import] parsed ${tree.modules.length} modules, ${tree.modules.reduce((n, m) => n + m.lessons.length, 0)} lessons`);

    const res = await importTree({
        productKey: args.product,
        trackSlug,
        tree,
    });

    console.log(`[import] track=${res.trackId}`);
    console.log(`[import]   modules upserted:  ${res.modulesUpserted}`);
    console.log(`[import]   lessons changed:   ${res.lessonsChanged}`);
    console.log(`[import]   lessons unchanged: ${res.lessonsUnchanged}`);

    await db.close();
    console.log('[import] done');
}

if (require.main === module) {
    main().catch((err) => { console.error(err); process.exit(1); });
}
