import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  loadPins,
  pinnedDrafter,
  pinnedModel,
  profilePathsOf,
  verifyPins
} from '../backends/atlas-sparkglm/verify-pins.mjs';
import {
  applyRecipeOptions,
  loadRecipeById,
  loadRecipeVersion,
  recipeOptionCombinations,
  recipeWithInstalledOptions,
  validateRecipe
} from '../src/recipes.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const recipeId = 'linux-nvidia-dgx-spark-glm53-atlas';
const manifestArg = '${repoRoot}/backends/atlas-sparkglm/pins-0.3.1.json';
const pins = loadPins(path.join(root, 'backends/atlas-sparkglm/pins-0.3.1.json'));
// Version 2 (SparkGLM 0.3.1, archived) is where the options were introduced; the tests of the
// options themselves run against it. The current version is checked at the end of this file.
const recipe = await loadRecipeVersion(recipeId, 2);
const resolved = (options) => applyRecipeOptions(recipe, options);
const members = (r) => r.models[0].settings.placement.members;
const envOf = (r) => {
  const args = members(r)[1].runtimeSettings.bootstrap.createArgs;
  return Object.fromEntries(
    args.filter((_, i) => args[i - 1] === '-e').map((entry) => entry.split(/=(.*)/s).slice(0, 2))
  );
};

// The documents a recipe that replaces another must reproduce, compared on what
// LLooM installs: models, requirements and setup commands.
function installed(r) {
  return {
    requirements: r.requirements,
    models: r.models,
    steps: r.setup.steps.map(({ title, ...step }) => step)
  };
}

// The four-Spark lane was a separate recipe with its own names; renamed, and
// with its env in any order (docker does not care), it must match exactly.
function asOneRecipe(r) {
  const renamed = JSON.parse(
    JSON.stringify(installed(r))
      .replaceAll('glm-5.3-flash-atlas-tp4', 'glm-5.3-flash-atlas')
      .replaceAll('glm53-flash-atlas-tp4', 'glm53-flash-atlas')
      .replaceAll('lloom-atlas-sparkglm-tp4-', 'lloom-atlas-sparkglm-')
      .replace(/pins-0\.3\.1-(v80|tp4)\.json/g, 'pins-0.3.1.json')
  );
  for (const member of renamed.models[0].settings.placement.members) {
    const args = member.runtimeSettings.bootstrap.createArgs;
    const units = [];
    for (let i = 0; i < args.length; i += 2) units.push(`${args[i]} ${args[i + 1]}`);
    member.runtimeSettings.bootstrap.createArgs = units.sort();
  }
  return renamed;
}

test('the recipe is valid in every combination and installs SparkGLM 0.3.1', () => {
  assert.deepEqual(validateRecipe(recipe, {}, { checkLocalReferences: false }), []);
  assert.equal(recipe.version, 2);
  assert.deepEqual(
    recipeOptionCombinations(recipe),
    ['2', '4'].flatMap((sparks) =>
      ['v81', 'v80', 'dflash2'].flatMap((drafter) =>
        ['full', 'shared'].flatMap((memory) => ['4', '8'].map((streams) => ({ sparks, drafter, memory, streams })))
      )
    )
  );
  assert.deepEqual(recipe.selectedOptions, { sparks: '2', drafter: 'v81', memory: 'full', streams: '4' });
  assert.deepEqual(resolved({ sparks: '4' }).selectedOptions, {
    sparks: '4',
    drafter: 'dflash2',
    memory: 'full',
    streams: '4'
  });
  // `shared` leaves room for a Spark's other services: a smaller budget and GPU share, nothing else.
  const shared = resolved({ memory: 'shared' });
  assert.equal(shared.requirements.memoryGb, 108);
  assert.equal(recipe.requirements.memoryGb, 114);
  assert.equal(
    JSON.stringify(shared)
      .replaceAll('SPARKGLM_GPU_MEMORY_UTILIZATION=0.88', 'SPARKGLM_GPU_MEMORY_UTILIZATION=0.91')
      .replaceAll('"memoryGb":108', '"memoryGb":114')
      .replace('"memory":"shared"', '"memory":"full"'),
    JSON.stringify(recipe)
  );
  // `streams 8` is the pair's 8x128k profile; four Sparks keep their one qualified profile.
  const eight = JSON.stringify(resolved({ streams: '8' }));
  assert.match(eight, /SPARKGLM_PROFILE=8x128k/);
  assert.match(eight, /ATLAS_CONTEXT_WINDOW=131072/);
  assert.match(eight, /"maxActiveRequests":8/);
  assert.equal(
    JSON.stringify(resolved({ sparks: '4', streams: '8' })).replace('"streams":"8"', '"streams":"4"'),
    JSON.stringify(resolved({ sparks: '4' }))
  );
  assert.deepEqual(verifyPins(pins), []);
  assert.equal(pins.source.revision, '33fe02f83a9edf96ae38ebe4fc6a8ec8e7603f90');
  for (const step of recipe.setup.steps.filter((s) => ['verify-atlas-pins', 'build-atlas-image'].includes(s.id))) {
    assert.ok(step.args.includes(manifestArg), `${step.id} checks the one manifest`);
  }
});

test('two Sparks with v80 install exactly what the pair recipe installs', async () => {
  const pair = await loadRecipeVersion('linux-nvidia-dgx-spark-2x-glm53-atlas', 4);
  assert.deepEqual(asOneRecipe(resolved({ sparks: '2', drafter: 'v80' })), asOneRecipe(pair));
  // Same order too: nothing about the existing pair install moves.
  assert.deepEqual(
    members(resolved({ sparks: '2', drafter: 'v80' })).map((m) => m.runtimeSettings.bootstrap.createArgs),
    members(pair).map((m) => m.runtimeSettings.bootstrap.createArgs)
  );
});

test('v81 is pinned to the versionless Enntity repository and changes only the drafter', async () => {
  assert.deepEqual(pinnedDrafter(pins, 'v81'), {
    repo: 'Enntity/GLM-5.3-Flash-DFlash2-enntity',
    revision: 'ee5ed56e3ed2e59fd2d5177fe6773b2f6fb4aa80'
  });
  // v80 keeps the repository name it was installed from (the old name
  // redirects), so its folder and acquisition record on existing hosts stand.
  assert.equal(pinnedDrafter(pins, 'v80').repo, 'Enntity/GLM-5.3-Flash-DFlash2-enntity-v80');
  const asV80 = JSON.parse(
    JSON.stringify(installed(resolved({ sparks: '2', drafter: 'v81' })))
      .replaceAll('ee5ed56e3ed2e59fd2d5177fe6773b2f6fb4aa80', '8416cdfbf4cfb302b86a058cb5f5b89f891350c0')
      .replaceAll('GLM-5.3-Flash-DFlash2-enntity', 'GLM-5.3-Flash-DFlash2-enntity-v80')
  );
  assert.deepEqual(asV80, installed(resolved({ sparks: '2', drafter: 'v80' })));
});

test('version 1 still installs v80 by default on two Sparks', async () => {
  const v1 = await loadRecipeVersion(recipeId, 1);
  assert.equal(v1.version, 1);
  assert.deepEqual(v1.selectedOptions, { sparks: '2', drafter: 'v80' });
  assert.deepEqual(installed(v1), installed(resolved({ sparks: '2', drafter: 'v80' })));
});

test('four Sparks with dflash2 install what the 0.3.1 TP-4 recipe installs, under one name', async () => {
  const tp4 = await loadRecipeVersion('linux-nvidia-dgx-spark-4x-glm53-atlas-tp4', 3);
  assert.deepEqual(asOneRecipe(resolved({ sparks: '4', drafter: 'dflash2' })), asOneRecipe(tp4));
});

test('each drafter is acquired, mounted and served from its pin, at either size', () => {
  for (const options of recipeOptionCombinations(recipe)) {
    const r = resolved(options);
    const pinned = pinnedDrafter(pins, options.drafter);
    const directory = pinned.repo.replace('/', '--');
    const step = r.setup.steps.find((s) => s.id === 'download-atlas-drafter');
    assert.deepEqual([step.model, step.revision], [pinned.repo, pinned.revision], JSON.stringify(options));
    for (const member of members(r)) {
      const args = member.runtimeSettings.bootstrap.createArgs;
      assert.ok(args.includes(`DRAFTER_PATH=\${modelRoot}/${directory}`));
      assert.ok(args.includes(`type=bind,src=\${modelRoot}/${directory},dst=\${modelRoot}/${directory},readonly`));
      assert.ok(
        !args.some((arg) => /DFlash2(-enntity(-v80)?)?[,/]/.test(arg) && !arg.includes(directory)),
        'no other drafter'
      );
    }
    const env = envOf(r);
    const four = options.sparks === '4';
    assert.equal(env.SPARKGLM_PROFILE, four ? '4x1m-tp4' : options.streams === '8' ? '8x128k' : '4x1m');
    assert.equal(env.SPARKGLM_TOPOLOGY, four ? 'chain' : 'pair');
    assert.equal(r.requirements.cluster.nodes, four ? 4 : 2);
    assert.ok(
      profilePathsOf(pins).includes(`/opt/atlas/profiles/${env.SPARKGLM_PROFILE}.json`),
      'the profile is pinned'
    );
  }
});

test('the pin checker takes a drafter map and a profile list, and keeps the old single forms', () => {
  assert.throws(() => pinnedDrafter(pins, 'eagle'), /no drafter eagle; it pins v81, v80, dflash2/);
  const legacy = loadPins(path.join(root, 'backends/atlas-sparkglm/pins-0.3.0-v80.json'));
  assert.deepEqual(verifyPins(legacy), []);
  assert.equal(pinnedDrafter(legacy).repo, 'Enntity/GLM-5.3-Flash-DFlash2-enntity-v80');
  assert.deepEqual(profilePathsOf(legacy), ['/opt/atlas/profiles/4x1m.json']);
  const broken = structuredClone(pins);
  broken.drafters.dflash2.revision = 'TODO';
  broken.drafters['Bad Name'] = { repo: 'x/y', revision: 'a'.repeat(40) };
  broken.image.profilePaths.push('/tmp/elsewhere.json');
  const failures = verifyPins(broken).join('\n');
  assert.match(failures, /drafters\.dflash2\.revision is a placeholder/);
  assert.match(failures, /drafter name Bad Name must be lowercase/);
  assert.match(failures, /image\.profilePaths must be plain paths under \/opt\/atlas, got \/tmp\/elsewhere\.json/);
  const none = structuredClone(pins);
  delete none.drafters;
  assert.match(verifyPins(none).join('\n'), /drafter is missing/);
});

test('version 3 is the SparkGLM 0.3.2 candidate and installs version 2 with only its pins changed', async () => {
  const v3 = await loadRecipeVersion(recipeId, 3);
  assert.equal(v3.version, 3);
  assert.match(v3.name, /SparkGLM 0\.3\.2 candidate/);
  assert.deepEqual(validateRecipe(v3, {}, { checkLocalReferences: false }), []);
  assert.deepEqual(recipeOptionCombinations(v3), recipeOptionCombinations(recipe));
  assert.deepEqual(v3.selectedOptions, recipe.selectedOptions);
  const next = loadPins(path.join(root, 'backends/atlas-sparkglm/pins-0.3.2.json'));
  assert.deepEqual(verifyPins(next), []);
  assert.equal(next.engine.commit, 'f7cea50742de09470d5c6032cf135f895564239b');
  assert.equal(next.source.revision, 'a06b8ca36ca1e515ab7d1d96674355e90ca6bcdc');
  assert.equal(next.image.tag, `ghcr.io/enntity/atlas-sparkglm:${next.source.installTree.slice(0, 12)}`);
  // Same checkpoint, drafters and profiles: only the product and its image move.
  for (const key of ['model', 'drafters']) assert.deepEqual(next[key], pins[key], key);
  assert.deepEqual(profilePathsOf(next), profilePathsOf(pins));
  for (const options of recipeOptionCombinations(recipe)) {
    const swapped = JSON.stringify(installed(applyRecipeOptions(recipe, options)))
      .replaceAll('pins-0.3.1.json', 'pins-0.3.2.json')
      .replaceAll(pins.image.reference, next.image.reference);
    assert.deepEqual(installed(applyRecipeOptions(v3, options)), JSON.parse(swapped), JSON.stringify(options));
    for (const member of members(applyRecipeOptions(v3, options)))
      assert.equal(member.runtimeSettings.bootstrap.image, next.image.reference);
  }
});

test('version 4 is the SparkGLM 0.3.3 candidate: new pins, the Apache reference drafter, and dflash2 by default', async () => {
  const v3 = await loadRecipeVersion(recipeId, 3);
  const v4 = await loadRecipeVersion(recipeId, 4);
  assert.equal(v4.version, 4);
  assert.match(v4.name, /SparkGLM 0\.3\.3 candidate/);
  assert.deepEqual(validateRecipe(v4, {}, { checkLocalReferences: false }), []);
  assert.deepEqual(recipeOptionCombinations(v4), recipeOptionCombinations(v3));
  const before = loadPins(path.join(root, 'backends/atlas-sparkglm/pins-0.3.2.json'));
  const next = loadPins(path.join(root, 'backends/atlas-sparkglm/pins-0.3.3.json'));
  assert.deepEqual(verifyPins(next), []);
  assert.equal(next.engine.commit, 'a703c117e33545c4692ab0042fa54c537cc5e661');
  assert.equal(next.source.revision, '08c46830095bdd869890b7dc8b8bcf14fc9243d2');
  assert.equal(next.image.tag, `ghcr.io/enntity/atlas-sparkglm:${next.source.installTree.slice(0, 12)}`);
  // Same checkpoint, profiles and Enntity drafters; only the reference drafter's revision moves.
  assert.deepEqual(next.model, before.model);
  assert.deepEqual(profilePathsOf(next), profilePathsOf(before));
  assert.equal(next.drafters.dflash2.revision, '6cc6c481eee930a5139619ed919f78726371adbc');
  assert.deepEqual({ ...next.drafters, dflash2: before.drafters.dflash2 }, before.drafters);
  // Without --drafter both sizes now install the reference drafter.
  for (const sparks of ['2', '4']) {
    const text = JSON.stringify(installed(applyRecipeOptions(v4, { sparks })));
    assert.match(text, /incoai--GLM-5\.3-Flash-DFlash2/, sparks);
    assert.match(text, /6cc6c481eee930a5139619ed919f78726371adbc/, sparks);
    assert.doesNotMatch(text, /DFlash2-enntity/, sparks);
  }
  // With the options spelled out, version 4 is version 3 with the pins, image and that revision swapped.
  for (const options of recipeOptionCombinations(v3)) {
    const swapped = JSON.stringify(installed(applyRecipeOptions(v3, options)))
      .replaceAll('pins-0.3.2.json', 'pins-0.3.3.json')
      .replaceAll(before.image.reference, next.image.reference)
      .replaceAll(before.drafters.dflash2.revision, next.drafters.dflash2.revision);
    assert.deepEqual(installed(applyRecipeOptions(v4, options)), JSON.parse(swapped), JSON.stringify(options));
    for (const member of members(applyRecipeOptions(v4, options)))
      assert.equal(member.runtimeSettings.bootstrap.image, next.image.reference);
  }
});

test('version 5 is the SparkGLM 0.3.4 candidate: version 4 with the pins, image and engine swapped', async () => {
  const v4 = await loadRecipeVersion(recipeId, 4);
  const v5 = await loadRecipeVersion(recipeId, 5);
  assert.equal(v5.version, 5);
  assert.match(v5.name, /SparkGLM 0\.3\.4 candidate/);
  assert.deepEqual(validateRecipe(v5, {}, { checkLocalReferences: false }), []);
  assert.deepEqual(recipeOptionCombinations(v5), recipeOptionCombinations(v4));
  const before = loadPins(path.join(root, 'backends/atlas-sparkglm/pins-0.3.3.json'));
  const next = loadPins(path.join(root, 'backends/atlas-sparkglm/pins-0.3.4.json'));
  assert.deepEqual(verifyPins(next), []);
  assert.equal(next.engine.commit, '640d75951f84d0de998fe0b8cc4e274320cb9535');
  assert.equal(next.source.revision, 'fd52a4ccb4fba7dcc4e5b4a5177a699aae9d08ed');
  assert.equal(next.image.tag, `ghcr.io/enntity/atlas-sparkglm:${next.source.installTree.slice(0, 12)}`);
  assert.notEqual(next.image.reference, before.image.reference);
  // Same checkpoint, profiles and drafters: 0.3.4 changes the engine only.
  assert.deepEqual(next.model, before.model);
  assert.deepEqual(profilePathsOf(next), profilePathsOf(before));
  assert.deepEqual(next.drafters, before.drafters);
  for (const options of recipeOptionCombinations(v4)) {
    const swapped = JSON.stringify(installed(applyRecipeOptions(v4, options)))
      .replaceAll('pins-0.3.3.json', 'pins-0.3.4.json')
      .replaceAll(before.image.reference, next.image.reference);
    assert.deepEqual(installed(applyRecipeOptions(v5, options)), JSON.parse(swapped), JSON.stringify(options));
    for (const member of members(applyRecipeOptions(v5, options)))
      assert.equal(member.runtimeSettings.bootstrap.image, next.image.reference);
  }
});

test('version 6 is SparkGLM 0.3.5: version 5 with the pins, image and engine swapped', async () => {
  const v5 = await loadRecipeVersion(recipeId, 5);
  const v6 = await loadRecipeVersion(recipeId, 6);
  assert.equal(v6.version, 6);
  assert.match(v6.name, /SparkGLM 0\.3\.5\)/);
  assert.deepEqual(validateRecipe(v6, {}, { checkLocalReferences: false }), []);
  assert.deepEqual(recipeOptionCombinations(v6), recipeOptionCombinations(v5));
  const before = loadPins(path.join(root, 'backends/atlas-sparkglm/pins-0.3.4.json'));
  const next = loadPins(path.join(root, 'backends/atlas-sparkglm/pins-0.3.5.json'));
  assert.deepEqual(verifyPins(next), []);
  assert.equal(next.engine.commit, '59ead2996f3f453e5ea9031f41ff9638993bd877');
  assert.equal(next.source.revision, '44ffdc2b0c21c4d255932c983318ea5e0aeeb91d');
  assert.equal(next.image.tag, `ghcr.io/enntity/atlas-sparkglm:${next.source.installTree.slice(0, 12)}`);
  assert.notEqual(next.image.reference, before.image.reference);
  // Same checkpoint, profiles and drafters: 0.3.5 changes the engine and the switches its image sets.
  assert.deepEqual(next.model, before.model);
  assert.deepEqual(profilePathsOf(next), profilePathsOf(before));
  assert.deepEqual(next.drafters, before.drafters);
  for (const options of recipeOptionCombinations(v5)) {
    const swapped = JSON.stringify(installed(applyRecipeOptions(v5, options)))
      .replaceAll('pins-0.3.4.json', 'pins-0.3.5.json')
      .replaceAll(before.image.reference, next.image.reference);
    assert.deepEqual(installed(applyRecipeOptions(v6, options)), JSON.parse(swapped), JSON.stringify(options));
    for (const member of members(applyRecipeOptions(v6, options)))
      assert.equal(member.runtimeSettings.bootstrap.image, next.image.reference);
  }
});

test('version 7 is SparkGLM 0.3.6: version 6 with the pins, image and engine swapped', async () => {
  const v6 = await loadRecipeVersion(recipeId, 6);
  const v7 = await loadRecipeVersion(recipeId, 7);
  assert.equal(v7.version, 7);
  assert.match(v7.name, /SparkGLM 0\.3\.6\)/);
  assert.deepEqual(validateRecipe(v7, {}, { checkLocalReferences: false }), []);
  // Version 7 has every version 6 combination, once for each checkpoint its --model option offers.
  assert.deepEqual(
    recipeOptionCombinations(v7),
    recipeOptionCombinations(v6).flatMap((options) =>
      ['glm53-flash', 'sage-s21-flash'].map((model) => ({ ...options, model }))
    )
  );
  const before = loadPins(path.join(root, 'backends/atlas-sparkglm/pins-0.3.5.json'));
  const next = loadPins(path.join(root, 'backends/atlas-sparkglm/pins-0.3.6.json'));
  assert.deepEqual(verifyPins(next), []);
  assert.equal(next.engine.commit, '01d34b343be6d675d8a1d6185e5b044b804b900c');
  assert.equal(next.source.revision, '5e36d6bc23dbb862a4a1a415d9c697fc7f299de1');
  assert.equal(next.image.tag, `ghcr.io/enntity/atlas-sparkglm:${next.source.installTree.slice(0, 12)}`);
  assert.notEqual(next.image.reference, before.image.reference);
  // Same checkpoint, profiles and drafters: 0.3.6 changes the engine only.
  assert.deepEqual(next.model, before.model);
  assert.deepEqual(profilePathsOf(next), profilePathsOf(before));
  assert.deepEqual(next.drafters, before.drafters);
  for (const options of recipeOptionCombinations(v6)) {
    const swapped = JSON.stringify(installed(applyRecipeOptions(v6, options)))
      .replaceAll('pins-0.3.5.json', 'pins-0.3.6.json')
      .replaceAll(before.image.reference, next.image.reference);
    assert.deepEqual(installed(applyRecipeOptions(v7, options)), JSON.parse(swapped), JSON.stringify(options));
    for (const member of members(applyRecipeOptions(v7, options)))
      assert.equal(member.runtimeSettings.bootstrap.image, next.image.reference);
  }
});

test('version 8 is SparkGLM 0.3.6 as republished: version 7 with the pins, image and engine swapped', async () => {
  const v7 = await loadRecipeVersion(recipeId, 7);
  const v8 = await loadRecipeVersion(recipeId, 8);
  assert.equal(v8.version, 8);
  assert.match(v8.name, /SparkGLM 0\.3\.6\)/);
  assert.deepEqual(validateRecipe(v8, {}, { checkLocalReferences: false }), []);
  // Version 8 names its --model values as the products do (SparkGLM ./start.sh --model).
  const renamed = { 'glm53-flash': 'glm-5.3-flash', 'sage-s21-flash': 'sage-s2.1-flash' };
  const asV8 = (options) => ({ ...options, model: renamed[options.model] });
  assert.deepEqual(recipeOptionCombinations(v8), recipeOptionCombinations(v7).map(asV8));
  const before = loadPins(path.join(root, 'backends/atlas-sparkglm/pins-0.3.6.json'));
  const next = loadPins(path.join(root, 'backends/atlas-sparkglm/pins-0.3.6-7880aee26de2.json'));
  assert.deepEqual(verifyPins(next), []);
  assert.equal(next.engine.commit, '6bb95b52c173f2df488a74a7d3570c50110b8f6c');
  assert.equal(next.source.revision, 'e2ee39ae3fd7a2235085ddd0fb1aa52177e9875b');
  assert.equal(next.image.tag, `ghcr.io/enntity/atlas-sparkglm:${next.source.installTree.slice(0, 12)}`);
  assert.notEqual(next.image.reference, before.image.reference);
  // Same checkpoints, profiles and drafters: the republished image changes the launchers' default
  // mode, which this recipe sets explicitly, and adds a build-time engine test fix.
  assert.deepEqual(next.model, before.model);
  assert.deepEqual(
    next.models,
    Object.fromEntries(Object.entries(before.models).map(([name, pin]) => [renamed[name], pin]))
  );
  assert.deepEqual(profilePathsOf(next), profilePathsOf(before));
  assert.deepEqual(next.drafters, before.drafters);
  for (const options of recipeOptionCombinations(v7)) {
    const swapped = JSON.stringify(installed(applyRecipeOptions(v7, options)))
      .replaceAll('pins-0.3.6.json', 'pins-0.3.6-7880aee26de2.json')
      .replaceAll(before.image.reference, next.image.reference);
    assert.deepEqual(installed(applyRecipeOptions(v8, asV8(options))), JSON.parse(swapped), JSON.stringify(options));
    for (const member of members(applyRecipeOptions(v8, asV8(options)))) {
      assert.equal(member.runtimeSettings.bootstrap.image, next.image.reference);
      assert.ok(member.runtimeSettings.bootstrap.createArgs.includes('SPARKGLM_MODE=spark'));
    }
  }
});

test('version 9 is SparkGLM 0.3.7: version 8 with the pins, image and engine swapped', async () => {
  const v8 = await loadRecipeVersion(recipeId, 8);
  const v9 = await loadRecipeVersion(recipeId, 9);
  assert.equal(v9.version, 9);
  assert.match(v9.name, /SparkGLM 0\.3\.7\)/);
  assert.deepEqual(validateRecipe(v9, {}, { checkLocalReferences: false }), []);
  assert.deepEqual(recipeOptionCombinations(v9), recipeOptionCombinations(v8));
  const before = loadPins(path.join(root, 'backends/atlas-sparkglm/pins-0.3.6-7880aee26de2.json'));
  const next = loadPins(path.join(root, 'backends/atlas-sparkglm/pins-0.3.7.json'));
  assert.deepEqual(verifyPins(next), []);
  assert.equal(next.engine.commit, '4d9cccfbb34dab22d45f0fd8e59543e2fdcefe9f');
  assert.equal(next.source.revision, '96bbc89e911f06484970bb199710d9dcdf3eb1ed');
  assert.equal(next.image.tag, `ghcr.io/enntity/atlas-sparkglm:${next.source.installTree.slice(0, 12)}`);
  assert.notEqual(next.image.reference, before.image.reference);
  assert.deepEqual(next.model, before.model);
  assert.deepEqual(next.models, before.models);
  assert.deepEqual(profilePathsOf(next), profilePathsOf(before));
  assert.deepEqual(next.drafters, before.drafters);
  for (const options of recipeOptionCombinations(v8)) {
    const swapped = JSON.stringify(installed(applyRecipeOptions(v8, options)))
      .replaceAll('pins-0.3.6-7880aee26de2.json', 'pins-0.3.7.json')
      .replaceAll(before.image.reference, next.image.reference);
    assert.deepEqual(installed(applyRecipeOptions(v9, options)), JSON.parse(swapped), JSON.stringify(options));
    for (const member of members(applyRecipeOptions(v9, options))) {
      assert.equal(member.runtimeSettings.bootstrap.image, next.image.reference);
      assert.ok(member.runtimeSettings.bootstrap.createArgs.includes('SPARKGLM_MODE=spark'));
    }
  }
});

test('the current version is 9, SparkGLM 0.3.7, and earlier versions install by number', async () => {
  const current = await loadRecipeById(recipeId);
  assert.equal(current.version, 9);
  assert.deepEqual(current, await loadRecipeVersion(recipeId, 9));
  assert.doesNotMatch(JSON.stringify(current), /Candidate:|candidate\)/);
  const manifest = loadPins(path.join(root, 'backends/atlas-sparkglm/pins-0.3.7.json'));
  assert.doesNotMatch(manifest.note, /Candidate:/);
  // Without options it installs a pair with the reference drafter.
  const plain = applyRecipeOptions(current, {});
  assert.equal(members(plain).length, 2);
  assert.match(envOf(plain).DRAFTER_PATH, /incoai--GLM-5\.3-Flash-DFlash2$/);
  assert.match(envOf(plain).MODEL_PATH, /nvidia--GLM-5\.3-Flash-FP4-Local$/);
  for (const version of [2, 3, 4, 5, 6, 7, 8])
    assert.equal((await loadRecipeVersion(recipeId, version)).version, version);
});

test('--model serves another pinned checkpoint of the same architecture and changes nothing else', async () => {
  const current = await loadRecipeById(recipeId);
  const manifest = loadPins(path.join(root, 'backends/atlas-sparkglm/pins-0.3.7.json'));
  assert.deepEqual(verifyPins(manifest), []);
  assert.equal(current.selectedOptions.model, 'glm-5.3-flash');
  // The values are the products' own --model names (SparkGLM ./start.sh --model).
  assert.deepEqual(Object.keys(current.options.model.values), ['glm-5.3-flash', 'sage-s2.1-flash']);
  const glm = pinnedModel(manifest, 'glm-5.3-flash');
  const sage = pinnedModel(manifest, 'sage-s2.1-flash');
  assert.deepEqual(glm, manifest.model);
  assert.deepEqual(sage, {
    repo: 'Enntity/Sage-S2.1-Flash-NVFP4',
    revision: '6967e49571a951ac0c71bb554eeeca365e838130'
  });
  const directory = (pin) => pin.repo.replace('/', '--');
  for (const options of recipeOptionCombinations(current)) {
    const r = applyRecipeOptions(current, options);
    const pinned = pinnedModel(manifest, options.model);
    const other = options.model === 'glm-5.3-flash' ? sage : glm;
    const step = r.setup.steps.find((s) => s.id === 'download-atlas-model');
    assert.deepEqual([step.model, step.revision], [pinned.repo, pinned.revision], JSON.stringify(options));
    assert.equal(r.models[0].model, pinned.repo);
    // Routes and aliases name the pair's endpoint, so it keeps one id whichever checkpoint it serves.
    assert.equal(r.models[0].gatewayModel, 'glm-5.3-flash-atlas');
    for (const member of members(r)) {
      const args = member.runtimeSettings.bootstrap.createArgs;
      assert.ok(args.includes(`MODEL_PATH=\${modelRoot}/${directory(pinned)}`));
      assert.ok(
        args.includes(
          `type=bind,src=\${modelRoot}/${directory(pinned)},dst=\${modelRoot}/${directory(pinned)},readonly`
        )
      );
      assert.ok(!args.some((arg) => arg.includes(directory(other))), 'no other checkpoint');
    }
    // Sage differs from GLM in the checkpoint it acquires, mounts and names, and in nothing else.
    if (options.model === 'sage-s2.1-flash') {
      const asGlm = JSON.stringify(installed(r))
        .replaceAll(sage.repo, glm.repo)
        .replaceAll(directory(sage), directory(glm))
        .replaceAll(sage.revision, glm.revision)
        .replaceAll('Sage S2.1 Flash NVFP4', 'GLM-5.3 Flash FP4-Local');
      assert.deepEqual(
        JSON.parse(asGlm),
        installed(applyRecipeOptions(current, { ...options, model: 'glm-5.3-flash' })),
        JSON.stringify(options)
      );
    }
  }
});

test('the earlier --model names still select their checkpoints, typed or remembered', async () => {
  const current = await loadRecipeById(recipeId);
  for (const [old, now] of [
    ['glm53-flash', 'glm-5.3-flash'],
    ['sage-s21-flash', 'sage-s2.1-flash']
  ]) {
    const typed = applyRecipeOptions(current, { model: old, drafter: 'v81' });
    assert.equal(typed.selectedOptions.model, now);
    assert.deepEqual(installed(typed), installed(applyRecipeOptions(current, { model: now, drafter: 'v81' })));
    // A host installed by version 8 before the rename remembers the old value.
    const config = { runtimes: { group: { recipe: { id: recipeId, options: { model: old, drafter: 'v81' } } } } };
    const remembered = recipeWithInstalledOptions(current, config, { drafter: 'v80' });
    assert.deepEqual([remembered.selectedOptions.model, remembered.selectedOptions.drafter], [now, 'v80']);
    assert.equal(recipeWithInstalledOptions(current, config).selectedOptions.model, now);
  }
  // An alias must name a value and must not be one.
  const broken = structuredClone(await loadRecipeVersion(recipeId, 8));
  broken.options.model.aliases = { 'glm-5.3-flash': 'sage-s2.1-flash', old: 'missing' };
  const errors = validateRecipe(broken, {}, { checkLocalReferences: false }).join('\n');
  assert.match(errors, /option model alias glm-5\.3-flash is already one of its values/);
  assert.match(errors, /option model alias old names missing, which is not one of its values/);
});

test('the pin checker takes a map of named checkpoints beside the default one', () => {
  const manifest = loadPins(path.join(root, 'backends/atlas-sparkglm/pins-0.3.6.json'));
  assert.throws(() => pinnedModel(manifest, 'eagle'), /no model eagle; it pins glm53-flash, sage-s21-flash/);
  // Manifests from before the option pin one checkpoint.
  assert.deepEqual(pinnedModel(pins), pins.model);
  const broken = structuredClone(manifest);
  broken.models['sage-s21-flash'].revision = 'main';
  broken.models['Bad Name'] = { repo: 'x/y', revision: 'a'.repeat(40) };
  const failures = verifyPins(broken).join('\n');
  assert.match(failures, /models\.sage-s21-flash\.revision must be a 40-character lowercase git object id, got main/);
  assert.match(failures, /model name Bad Name must be lowercase/);
  const orphan = structuredClone(manifest);
  delete orphan.models['glm53-flash'];
  assert.match(verifyPins(orphan).join('\n'), /models must include the default model/);
});
