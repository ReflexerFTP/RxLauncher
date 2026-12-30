const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

async function check(name) {
    const view = {};
    for (const method of ["find", "text", "empty", "prop", "append", "prepend", "remove", "html", "scrollTop"]) view[method] = () => view;
    const scroll = {clientHeight: 500, scrollHeight: 500, scrollTop: 0, closest: () => null};
    const context = {URLSearchParams, $: () => view, document: {querySelector: () => scroll},
        RxVersionsUI: {TYPE_LABELS: {}}, MESSAGES: {mods: {}}, RxCollector: {writeLog() {}}, RxFavorites: {chipHtml: () => ""}};
    const source = fs.readFileSync(path.join(__dirname, "../web/js/" + name + ".js"), "utf8");
    const catalog = vm.runInNewContext(source + "\n" + name, context);
    catalog.target = () => ({loader: "fabric", game: "1.21"});
    catalog.blocker = () => null;
    catalog.facets = () => [];
    catalog.renderHeader = catalog.prependRecommended = catalog.setStatus = catalog.loadInstalled = () => {};
    catalog.cardHtml = () => "";
    const offsets = [];
    catalog.call = async (_, url) => {
        offsets.push(new URL(url, "http://localhost").searchParams.get("offset"));
        if (offsets.length > 3) throw new Error("bounded test");
        return {total_hits: 50, hits: offsets.length === 1 ? [{project_id: "one"}] : []};
    };
    await catalog.search();
    await new Promise(resolve => setImmediate(resolve));
    catalog.loadMoreIfNeeded();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(offsets, ["0", "1"], name);
    assert.equal(catalog.state.loading, false);
    assert.equal(catalog.state.failed, false);
    catalog.call = async () => ({total_hits: 1, hits: [{project_id: "new"}]});
    await catalog.search();
    assert.equal(catalog.state.offset, 1, "new searches still work");

    if (name === "RxModrinthCatalog") {
        let finish;
        catalog.call = () => new Promise(resolve => { finish = resolve; });
        const late = catalog.search();
        catalog.target = () => null;
        await catalog.search();
        finish({hits: [{project_id: "stale"}], total_hits: 1});
        await late;
        assert.equal(catalog.state.total, 0, "discard results for the previous target");
    }
}

(async () => {
    for (const name of ["RxCatalog", "RxModrinthCatalog"]) await check(name);
})().catch(error => { console.error(error); process.exitCode = 1; });
