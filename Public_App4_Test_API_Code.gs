/*******************************************************
 * STRIKE OF A RONIN — BACOOR BETTA SHOW 2026
 * APP #4 — MASTER CODE.GS
 *
 * CATEGORY VALIDATION HARDENING
 * - CATEGORIES is the authority for category identity.
 * - ENTRIES is the authority for real entries and names.
 * - CATEGORY_RESULTS is never trusted without verification.
 * - Duplicate entry numbers are never resolved by overwrite.
 * - Unresolved or ambiguous placements are returned blank.
 *
 * Keep APP #1, APP #2, APP #3 and the 30-second frontend
 * refresh unchanged. Do not deploy to production here.
 *******************************************************/

const CONFIG = {
  SPREADSHEET_ID: '1oNXtX2YV18g0H_pkp_-wW42FW7PnmdKxsCvsc8h9Nz0',
  SETTINGS_SHEET: 'SETTINGS',
  CATEGORY_SHEET: 'CATEGORIES',
  MAIN_SHEET: 'ENTRIES',
  CATEGORY_RESULTS_SHEET: 'CATEGORY_RESULTS',
  AWARDS_SHEET: 'AWARDS',
  JUDGES_SHEET: 'JUDGES',
  SPONSORS_SHEET: 'SPONSORS'
};

/* =====================================================
   WEB APP
===================================================== */

/* Original App #4 HTML doGet omitted only in this separate test API copy. */

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/* =====================================================
   DASHBOARD ENDPOINTS
===================================================== */

function getDashboardCriticalData() {
  const ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  const cache = { sheets: {}, images: {} };
  const categories = getCategories_(ss, cache);
  const statistics = getStatistics_(ss, cache);
  statistics.categories = categories.length;

  return {
    settings: getSettings_(ss, cache),
    statistics: statistics,
    categories: categories,
    nowJudging: getNowJudging_(ss, cache)
  };
}

function getDashboardSecondaryData() {
  const ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  const cache = { sheets: {}, images: {} };

  /*
   * FAST SECONDARY PAYLOAD
   * Keep the sections that can render quickly separate from the
   * verified category-results build, which also validates against ENTRIES.
   * This allows awards, judges, sponsors, and recent winners to appear
   * without waiting for Official Results / Category Champions processing.
   */
  return {
    recentWinners: getRecentWinners_(ss, cache),
    awards: getAwards_(ss, cache),
    judges: getJudges_(ss, cache),
    sponsors: getSponsors_(ss, cache)
  };
}

function getDashboardResultsData() {
  const ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  const cache = { sheets: {}, images: {} };

  return {
    categoryResults: getCategoryResults_(ss, cache),
    officialResults: getOfficialResultsFromEntries_(ss, cache)
  };
}

/*
 * OFFICIAL RESULTS — SOURCE OF TRUTH: ENTRIES.PLACE
 * Build one official result record per registered category from the
 * live PLACE/RANK/POSITION values. Existing CATEGORY_RESULTS data remains
 * separate for Category Champions and is not changed by this function.
 */
function getOfficialResultsFromEntries_(ss, cache) {
  const registry = app4GetCategoryRegistry_(ss, cache);
  const entryIndex = app4BuildEntryIndex_(ss, cache, registry);

  return registry.list.map(function(category) {
    const ranks = [1, 2, 3, 4].map(app4BlankPlacement_);

    if (entryIndex.placeIndex >= 0) {
      [1, 2, 3, 4].forEach(function(place, i) {
        const candidates = entryIndex.placements[category.code + '|' + place] || [];

        // A rank is only published when exactly one entry has that rank.
        if (candidates.length !== 1) return;

        const verified = app4VerifiedEntry_(entryIndex, candidates[0].number, category);
        if (verified) {
          ranks[i] = app4PlacementFromEntry_(verified, place);
        }
      });
    }

    return app4PackOfficialResults_(category, ranks);
  });
}

function getDashboardData() {
  const ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  const cache = { sheets: {}, images: {} };

  const categories = getCategories_(ss, cache);
  const statistics = getStatistics_(ss, cache);
  statistics.categories = categories.length;

  primeDashboardImages_(ss, cache);

  return {
    settings: getSettings_(ss, cache),
    statistics: statistics,
    categories: categories,
    recentWinners: getRecentWinners_(ss, cache),
    categoryResults: getCategoryResults_(ss, cache),
    nowJudging: getNowJudging_(ss, cache),
    awards: getAwards_(ss, cache),
    judges: getJudges_(ss, cache),
    sponsors: getSponsors_(ss, cache)
  };
}

/* =====================================================
   SHARED SHEET / HEADER HELPERS
===================================================== */

function getSheetValues_(ss, sheetName, cache) {
  if (cache && Object.prototype.hasOwnProperty.call(cache.sheets, sheetName)) {
    return cache.sheets[sheetName];
  }

  const sheet = ss.getSheetByName(sheetName);
  const values = sheet ? sheet.getDataRange().getValues() : [];

  if (cache) cache.sheets[sheetName] = values;
  return values;
}

function normalizeApp4Value_(value) {
  return String(value == null ? '' : value)
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();
}

function normalizeApp4Header_(value) {
  return normalizeApp4Value_(value).replace(/[\s.-]+/g, '_');
}

function findApp4HeaderIndex_(headers, aliases) {
  const wanted = aliases.map(normalizeApp4Header_);
  for (let i = 0; i < headers.length; i++) {
    if (wanted.indexOf(normalizeApp4Header_(headers[i])) >= 0) return i;
  }
  return -1;
}

function app4Headers_(values) {
  return values.length
    ? values[0].map(normalizeApp4Header_)
    : [];
}

function app4Index_(headers, aliases) {
  return findApp4HeaderIndex_(headers, aliases);
}

function app4HasData_(row) {
  return row.some(function(v) {
    return v !== '' && v !== null && v !== undefined;
  });
}

function app4EntryNumberIndex_(headers) {
  return app4Index_(headers, [
    'ENTRY_NO', 'ENTRY_NUMBER', 'ENTRY_NUM', 'ENTRY_ID',
    'ENTRY', 'ENTRY_CODE', 'TANK_NO', 'TANK_NUMBER',
    'TANK', 'TANK_ID'
  ]);
}

function app4EntryCategoryIndex_(headers) {
  return app4Index_(headers, [
    'CATEGORY', 'CATEGORY_NAME', 'CATEGORY_CODE',
    'CATEGORY_ID', 'CLASS', 'CLASS_NAME',
    'DIVISION', 'DIVISION_NAME'
  ]);
}

function app4PlayerIndex_(headers) {
  return app4Index_(headers, [
    'PLAYER', 'PLAYER_NAME', 'EXHIBITOR',
    'EXHIBITOR_NAME', 'OWNER', 'OWNER_NAME'
  ]);
}

function app4HandlerIndex_(headers) {
  return app4Index_(headers, [
    'HANDLER', 'HANDLER_NAME', 'FISH_HANDLER'
  ]);
}

/* =====================================================
   AUTHORITATIVE CATEGORY RESOLUTION

   A category is resolved ONLY through CATEGORIES.
   Code and name are exact normalized aliases.
   No fuzzy or partial category matching is allowed.
===================================================== */

function app4GetCategoryRegistry_(ss, cache) {
  const values = getSheetValues_(ss, CONFIG.CATEGORY_SHEET, cache);
  if (values.length <= 1) return { list: [], aliases: {} };

  const headers = app4Headers_(values);
  const codeIndex = app4Index_(headers, [
    'CODE', 'CATEGORY_CODE', 'CATEGORY_ID'
  ]);
  const nameIndex = app4Index_(headers, [
    'CATEGORY', 'CATEGORY_NAME', 'NAME', 'TITLE'
  ]);

  if (codeIndex < 0 || nameIndex < 0) {
    return { list: [], aliases: {} };
  }

  // Category codes must be unique. Names are allowed to repeat because
  // the entry-number prefix identifies which category an entry belongs to.
  const rows = [];
  const codeCounts = {};
  const nameCounts = {};

  values.slice(1).forEach(function(row) {
    const code = normalizeApp4Value_(row[codeIndex]);
    const name = normalizeApp4Value_(row[nameIndex]);
    if (!code || !name) return;

    rows.push({ code: code, name: name });
    codeCounts[code] = (codeCounts[code] || 0) + 1;
    nameCounts[name] = (nameCounts[name] || 0) + 1;
  });

  const registry = { list: [], aliases: {} };
  rows.forEach(function(item) {
    // A duplicated code cannot identify one authoritative category.
    if (codeCounts[item.code] !== 1) return;

    registry.list.push(item);
    registry.aliases['C:' + item.code] = item;
  });

  // Only unique names can be used as a standalone alias. Duplicate names
  // remain valid categories, but must be resolved through their unique code.
  registry.list.forEach(function(item) {
    if (nameCounts[item.name] === 1) {
      registry.aliases['N:' + item.name] = item;
    }
  });

  return registry;
}

function app4ResolveCategory_(registry, code, name) {
  code = normalizeApp4Value_(code);
  name = normalizeApp4Value_(name);

  const byCode = code ? registry.aliases['C:' + code] : null;
  const byName = name ? registry.aliases['N:' + name] : null;

  // When a code is supplied, it is authoritative, but any supplied name
  // must agree with that code's category name.
  if (code) {
    if (!byCode) return null;
    if (name && byCode.name !== name) return null;
    return byCode;
  }

  // Without a code, only an unambiguous category name is acceptable.
  return byName || null;
}

function app4ResolveEntryCategory_(registry, entryCategory, entryNumber) {
  const value = normalizeApp4Value_(entryCategory);
  const number = normalizeApp4Value_(entryNumber);
  if (!value) return null;

  // Entry numbers such as C2-0001 and D11-0001 carry the category code.
  // Use that code to distinguish categories that share the same display name.
  const prefixMatch = number.match(/^([A-Z][A-Z0-9]*)-/);
  if (prefixMatch) {
    const prefixCode = prefixMatch[1];
    const byPrefix = registry.aliases['C:' + prefixCode];
    if (!byPrefix) return null;

    // ENTRIES.CATEGORY is expected to contain the category name. Also accept
    // an exact code value for compatibility, but never accept a mismatch.
    if (value !== byPrefix.name && value !== byPrefix.code) return null;
    return byPrefix;
  }

  // Legacy rows without a category-code prefix can only be resolved when
  // the CATEGORY cell itself is an exact, unambiguous code or name.
  const byCode = registry.aliases['C:' + value];
  const byName = registry.aliases['N:' + value];
  if (byCode && byName && byCode !== byName) return null;
  return byCode || byName || null;
}

/* =====================================================
   SETTINGS
===================================================== */

function getSettings_(ss, cache) {
  const values = getSheetValues_(ss, CONFIG.SETTINGS_SHEET, cache);
  if (values.length <= 1) return {};

  const obj = {};
  values[0].forEach(function(header, i) {
    obj[header] = values[1][i];
  });

  if (obj.EVENT_DATE instanceof Date) {
    obj.EVENT_DATE = Utilities.formatDate(
      obj.EVENT_DATE,
      Session.getScriptTimeZone(),
      'MMMM d, yyyy'
    );
  }

  if (obj.BANNER_URL) {
    obj.BANNER_URL = normalizeDriveImageUrl_(obj.BANNER_URL);
  }

  return obj;
}

/* =====================================================
   STATISTICS
===================================================== */

function getStatistics_(ss, cache) {
  const values = getSheetValues_(ss, CONFIG.MAIN_SHEET, cache);
  const empty = {
    total: 0, judged: 0, pending: 0, judging: 0,
    scratched: 0, completed: 0, categories: 0
  };

  if (values.length <= 1) return empty;

  const headers = app4Headers_(values);
  const statusIndex = app4Index_(headers, ['STATUS']);
  const categoryIndex = app4EntryCategoryIndex_(headers);

  const stats = {
    total: 0, judged: 0, pending: 0, judging: 0,
    scratched: 0, completed: 0, categories: 0
  };
  const categorySet = {};

  values.slice(1).forEach(function(row) {
    if (!app4HasData_(row)) return;

    stats.total++;

    const status = normalizeApp4Value_(
      statusIndex >= 0 ? row[statusIndex] : ''
    );

    if (status === 'JUDGED') stats.judged++;
    else if (status === 'PENDING') stats.pending++;
    else if (status === 'JUDGING') stats.judging++;
    else if (status === 'SCRATCHED') stats.scratched++;
    else if (status === 'COMPLETED') stats.completed++;

    if (categoryIndex >= 0 && row[categoryIndex]) {
      categorySet[normalizeApp4Value_(row[categoryIndex])] = true;
    }
  });

  stats.categories = Object.keys(categorySet).length;
  return stats;
}

/* =====================================================
   CATEGORY CARDS

   Category entry counts use exact code/name resolution.
===================================================== */

function getCategories_(ss, cache) {
  const values = getSheetValues_(ss, CONFIG.CATEGORY_SHEET, cache);
  if (values.length <= 1) return [];

  const registry = app4GetCategoryRegistry_(ss, cache);
  const entryValues = getSheetValues_(ss, CONFIG.MAIN_SHEET, cache);
  const entryHeaders = app4Headers_(entryValues);
  const entryCategoryIndex = app4EntryCategoryIndex_(entryHeaders);
  const entryNumberIndex = app4EntryNumberIndex_(entryHeaders);
  const statusIndex = app4Index_(entryHeaders, ['STATUS']);

  const entryRows = entryValues.length > 1 ? entryValues.slice(1) : [];
  const headers = values[0];
  const codeIndex = app4Index_(app4Headers_(values), [
    'CODE', 'CATEGORY_CODE', 'CATEGORY_ID'
  ]);
  const nameIndex = app4Index_(app4Headers_(values), [
    'CATEGORY', 'CATEGORY_NAME', 'NAME', 'TITLE'
  ]);

  return values.slice(1).filter(app4HasData_).map(function(row) {
    const obj = {};
    headers.forEach(function(h, i) { obj[h] = row[i]; });

    const code = codeIndex >= 0 ? row[codeIndex] : '';
    const name = nameIndex >= 0 ? row[nameIndex] : '';
    const category = app4ResolveCategory_(registry, code, name);

    let categoryEntries = [];

    if (category && entryCategoryIndex >= 0) {
      categoryEntries = entryRows.filter(function(entryRow) {
        const resolved = app4ResolveEntryCategory_(
          registry,
          entryRow[entryCategoryIndex],
          entryNumberIndex >= 0 ? entryRow[entryNumberIndex] : ''
        );
        return resolved === category && app4HasData_(entryRow);
      });
    }

    obj.ENTRIES = categoryEntries.length;

    let active = 0;
    let judging = 0;
    let judged = 0;

    categoryEntries.forEach(function(entryRow) {
      const status = normalizeApp4Value_(
        statusIndex >= 0 ? entryRow[statusIndex] : ''
      );

      if (status === 'SCRATCHED') return;
      active++;
      if (status === 'JUDGING') judging++;
      if (status === 'JUDGED' || status === 'COMPLETED') judged++;
    });

    obj.STATUS = !category
      ? 'NO ENTRIES'
      : judging > 0
        ? 'NOW JUDGING'
        : active > 0 && judged === active
          ? 'FINAL RESULTS'
          : categoryEntries.length === 0
            ? 'NO ENTRIES'
            : 'PENDING';

    return obj;
  });
}

/* =====================================================
   VERIFIED ENTRY INDEX

   A duplicate entry number is intentionally kept as a list.
   Never overwrite one entry with another.
===================================================== */

function app4BuildEntryIndex_(ss, cache, registry) {
  const values = getSheetValues_(ss, CONFIG.MAIN_SHEET, cache);
  if (values.length <= 1) {
    return { values: [], headers: [], byNumber: {}, placements: {} };
  }

  const headers = app4Headers_(values);
  const entryIndex = app4EntryNumberIndex_(headers);
  const categoryIndex = app4EntryCategoryIndex_(headers);
  const playerIndex = app4PlayerIndex_(headers);
  const handlerIndex = app4HandlerIndex_(headers);
  const placeIndex = app4Index_(headers, ['PLACE', 'RANK', 'POSITION']);

  const index = {
    values: values.slice(1),
    headers: headers,
    byNumber: {},
    placements: {},
    entryIndex: entryIndex,
    categoryIndex: categoryIndex,
    playerIndex: playerIndex,
    handlerIndex: handlerIndex,
    placeIndex: placeIndex
  };

  index.values.forEach(function(row) {
    if (!app4HasData_(row) || entryIndex < 0 || categoryIndex < 0) return;

    const number = normalizeApp4Value_(row[entryIndex]);
    const category = app4ResolveEntryCategory_(
      registry, row[categoryIndex], row[entryIndex]
    );

    if (!number || !category) return;

    if (!index.byNumber[number]) index.byNumber[number] = [];
    index.byNumber[number].push({
      row: row,
      number: number,
      category: category,
      player: playerIndex >= 0 ? row[playerIndex] : '',
      handler: handlerIndex >= 0 ? row[handlerIndex] : ''
    });

    if (placeIndex >= 0) {
      const place = app4NormalizePlace_(row[placeIndex]);
      if (place) {
        const key = category.code + '|' + place;
        if (!index.placements[key]) index.placements[key] = [];
        index.placements[key].push({
          row: row,
          number: number,
          category: category,
          player: playerIndex >= 0 ? row[playerIndex] : '',
          handler: handlerIndex >= 0 ? row[handlerIndex] : ''
        });
      }
    }
  });

  return index;
}

function app4NormalizePlace_(value) {
  const raw = normalizeApp4Value_(value);

  if (['1', '1ST', 'FIRST', 'FIRST PLACE'].indexOf(raw) >= 0) return 1;
  if (['2', '2ND', 'SECOND', 'SECOND PLACE'].indexOf(raw) >= 0) return 2;
  if (['3', '3RD', 'THIRD', 'THIRD PLACE'].indexOf(raw) >= 0) return 3;
  if (['4', '4TH', 'FOURTH', 'FOURTH PLACE', 'PRINCE'].indexOf(raw) >= 0) return 4;

  return 0;
}

function app4VerifiedEntry_(entryIndex, entryNumber, category) {
  const number = normalizeApp4Value_(entryNumber);
  if (!number || !category) return null;

  const matches = entryIndex.byNumber[number] || [];
  const correct = matches.filter(function(item) {
    return item.category === category;
  });

  // Even if only one duplicate has the requested category, reject the
  // number if the same number also identifies an entry in another category.
  if (matches.length !== 1 || correct.length !== 1) return null;

  return correct[0];
}

function app4BlankPlacement_(place) {
  return {
    PLACE: place,
    ENTRY_NO: '',
    PLAYER: '',
    HANDLER: ''
  };
}

function app4PlacementFromEntry_(item, place) {
  return {
    PLACE: place,
    ENTRY_NO: item.number,
    PLAYER: item.player || '',
    HANDLER: item.handler || ''
  };
}

function app4PackOfficialResults_(category, ranks) {
  return {
    CODE: category.code,
    CATEGORY: category.name,
    FIRST: ranks[0].ENTRY_NO,
    FIRST_PLAYER: ranks[0].PLAYER,
    FIRST_HANDLER: ranks[0].HANDLER,
    SECOND: ranks[1].ENTRY_NO,
    SECOND_PLAYER: ranks[1].PLAYER,
    SECOND_HANDLER: ranks[1].HANDLER,
    THIRD: ranks[2].ENTRY_NO,
    THIRD_PLAYER: ranks[2].PLAYER,
    THIRD_HANDLER: ranks[2].HANDLER,
    PRINCE: ranks[3].ENTRY_NO,
    PRINCE_PLAYER: ranks[3].PLAYER,
    PRINCE_HANDLER: ranks[3].HANDLER,
    ROWS: ranks
  };
}

/* =====================================================
   CATEGORY RESULTS — DASHBOARD DATA

   Supports wide CATEGORY_RESULTS rows:
   CATEGORY CODE / CATEGORY NAME / FIRST / SECOND / THIRD / PRINCE

   Each placement is verified against a unique real entry
   in the exact resolved category before it is returned.
===================================================== */

function getCategoryResults_(ss, cache) {
  const values = getSheetValues_(ss, CONFIG.CATEGORY_RESULTS_SHEET, cache);
  if (values.length <= 1) return [];

  const registry = app4GetCategoryRegistry_(ss, cache);
  const entryIndex = app4BuildEntryIndex_(ss, cache, registry);
  const headers = app4Headers_(values);
  const rawHeaders = values[0];

  const codeIndex = app4Index_(headers, [
    'CODE', 'CATEGORY_CODE', 'CATEGORY_ID'
  ]);
  const nameIndex = app4Index_(headers, [
    'CATEGORY', 'CATEGORY_NAME', 'NAME', 'TITLE'
  ]);

  const placementFields = [
    { key: 'FIRST', aliases: ['FIRST', 'FIRST_PLACE', 'PLACE_1', '1ST'] },
    { key: 'SECOND', aliases: ['SECOND', 'SECOND_PLACE', 'PLACE_2', '2ND'] },
    { key: 'THIRD', aliases: ['THIRD', 'THIRD_PLACE', 'PLACE_3', '3RD'] },
    { key: 'PRINCE', aliases: ['PRINCE', 'FOURTH', 'FOURTH_PLACE', 'PLACE_4', '4TH'] }
  ];

  return values.slice(1).filter(app4HasData_).map(function(row) {
    const result = {};
    rawHeaders.forEach(function(h, i) { result[h] = row[i]; });

    const category = app4ResolveCategory_(
      registry,
      codeIndex >= 0 ? row[codeIndex] : '',
      nameIndex >= 0 ? row[nameIndex] : ''
    );

    placementFields.forEach(function(field) {
      const placeIndex = app4Index_(headers, field.aliases);
      const number = placeIndex >= 0 ? row[placeIndex] : '';
      const verified = category
        ? app4VerifiedEntry_(entryIndex, number, category)
        : null;

      result[field.key] = verified ? verified.number : '';
      result[field.key + '_PLAYER'] = verified ? verified.player : '';
      result[field.key + '_HANDLER'] = verified ? verified.handler : '';
    });

    return result;
  });
}

/* =====================================================
   CATEGORY ENTRY POPUP — ON-DEMAND

   Resolves the requested category through CATEGORIES first.
   Returns [] for unresolved categories.
   Entry CATEGORY must exactly equal that category's code
   or name after normalization.
===================================================== */

function getCategoryEntries(categoryCode, categoryName) {
  const ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  const registry = app4GetCategoryRegistry_(ss, null);
  const category = app4ResolveCategory_(registry, categoryCode, categoryName);

  if (!category) return [];

  const values = ss.getSheetByName(CONFIG.MAIN_SHEET)
    ? ss.getSheetByName(CONFIG.MAIN_SHEET).getDataRange().getValues()
    : [];

  if (values.length <= 1) return [];

  const headers = app4Headers_(values);
  const categoryIndex = app4EntryCategoryIndex_(headers);
  const entryIndex = app4EntryNumberIndex_(headers);
  const playerIndex = app4PlayerIndex_(headers);
  const handlerIndex = app4HandlerIndex_(headers);
  const statusIndex = app4Index_(headers, ['STATUS', 'ENTRY_STATUS', 'JUDGING_STATUS']);
  const tankIndex = app4Index_(headers, ['TANK_NO', 'TANK_NUMBER', 'TANK', 'TANK_ID']);

  if (categoryIndex < 0 || entryIndex < 0) return [];

  const matchingRows = values.slice(1).filter(function(row) {
    if (!app4HasData_(row)) return false;
    const resolved = app4ResolveEntryCategory_(
      registry, row[categoryIndex], row[entryIndex]
    );
    return resolved === category;
  });

  // Do not display ambiguous entry numbers in the popup.
  const counts = {};
  matchingRows.forEach(function(row) {
    const number = normalizeApp4Value_(row[entryIndex]);
    if (number) counts[number] = (counts[number] || 0) + 1;
  });

  return matchingRows.filter(function(row) {
    const number = normalizeApp4Value_(row[entryIndex]);
    return number && counts[number] === 1;
  }).map(function(row) {
    return {
      ENTRY_NO: row[entryIndex] || '',
      PLAYER: playerIndex >= 0 ? row[playerIndex] || '' : '',
      HANDLER: handlerIndex >= 0 ? row[handlerIndex] || '' : '',
      TANK_NO: tankIndex >= 0 ? row[tankIndex] || '' : '',
      STATUS: statusIndex >= 0 ? row[statusIndex] || '' : ''
    };
  });
}

/* =====================================================
   OFFICIAL CATEGORY RESULTS — ON-DEMAND

   Priority:
   1. Verified ranked placements in ENTRIES, if PLACE/RANK
      exists and the category has ranked entries.
   2. CATEGORY_RESULTS placements, but only after exact
      category resolution and unique entry verification.

   No unverified fallback is allowed.
===================================================== */

function getOfficialCategoryResults(categoryCode, categoryName) {
  const ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  const registry = app4GetCategoryRegistry_(ss, null);
  const category = app4ResolveCategory_(registry, categoryCode, categoryName);

  if (!category) return null;

  const entryIndex = app4BuildEntryIndex_(ss, null, registry);
  const ranks = [1, 2, 3, 4].map(app4BlankPlacement_);

  // Prefer placements maintained directly on verified ENTRIES rows.
  if (entryIndex.placeIndex >= 0) {
    let foundAny = false;

    [1, 2, 3, 4].forEach(function(place, i) {
      const candidates = entryIndex.placements[category.code + '|' + place] || [];

      // Duplicate rank assignments are ambiguous; do not choose one.
      if (candidates.length === 1) {
        const candidate = candidates[0];
        const verified = app4VerifiedEntry_(
          entryIndex, candidate.number, category
        );

        if (verified) {
          ranks[i] = app4PlacementFromEntry_(verified, place);
          foundAny = true;
        }
      }
    });

    if (foundAny) return app4PackOfficialResults_(category, ranks);
  }

  // CATEGORY_RESULTS is a nomination source only, never a source of truth.
  const values = getSheetValues_(
    ss, CONFIG.CATEGORY_RESULTS_SHEET, null
  );

  if (values.length <= 1) {
    return app4PackOfficialResults_(category, ranks);
  }

  const headers = app4Headers_(values);
  const codeIndex = app4Index_(headers, [
    'CODE', 'CATEGORY_CODE', 'CATEGORY_ID'
  ]);
  const nameIndex = app4Index_(headers, [
    'CATEGORY', 'CATEGORY_NAME', 'NAME', 'TITLE'
  ]);

  const resultRows = values.slice(1).filter(function(row) {
    const resolved = app4ResolveCategory_(
      registry,
      codeIndex >= 0 ? row[codeIndex] : '',
      nameIndex >= 0 ? row[nameIndex] : ''
    );
    return resolved === category;
  });

  // Multiple rows for the same category are ambiguous. Do not select
  // an arbitrary stale or duplicate result row.
  if (resultRows.length !== 1) {
    return app4PackOfficialResults_(category, ranks);
  }

  const row = resultRows[0];

  const placementFields = [
    ['FIRST', ['FIRST', 'FIRST_PLACE', 'PLACE_1', '1ST']],
    ['SECOND', ['SECOND', 'SECOND_PLACE', 'PLACE_2', '2ND']],
    ['THIRD', ['THIRD', 'THIRD_PLACE', 'PLACE_3', '3RD']],
    ['PRINCE', ['PRINCE', 'FOURTH', 'FOURTH_PLACE', 'PLACE_4', '4TH']]
  ];

  placementFields.forEach(function(field, i) {
    const index = app4Index_(headers, field[1]);
    const number = index >= 0 ? row[index] : '';
    const verified = app4VerifiedEntry_(entryIndex, number, category);

    if (verified) {
      ranks[i] = app4PlacementFromEntry_(verified, i + 1);
    }
  });

  return app4PackOfficialResults_(category, ranks);
}

/* =====================================================
   RECENT WINNERS
   Dedicated RECENT_WINNERS sheet only.
===================================================== */

function getRecentWinners_(ss, cache) {
  const values = getSheetValues_(ss, 'RECENT_WINNERS', cache);
  if (values.length <= 1) return [];

  const headers = app4Headers_(values);
  const codeIndex = app4Index_(headers, ['CATEGORY_CODE', 'CODE']);
  const nameIndex = app4Index_(headers, ['CATEGORY_NAME', 'NAME']);
  const entryIndex = app4Index_(headers, ['ENTRY_NUMBER', 'ENTRY_NO', 'ENTRY_NUM', 'ENTRY']);
  const orderIndex = app4Index_(headers, ['DISPLAY_ORDER', 'ORDER']);

  if ([codeIndex, nameIndex, entryIndex, orderIndex].some(function(i) {
    return i < 0;
  })) return [];

  return values.slice(1).map(function(row, i) {
    const code = String(row[codeIndex] || '').trim();
    const name = String(row[nameIndex] || '').trim();
    const number = String(row[entryIndex] || '').trim();
    const rawOrder = String(row[orderIndex] || '').trim();

    if (!code || !name || !number) return null;

    const order = Number(rawOrder);
    return {
      CATEGORY_CODE: code,
      CATEGORY_NAME: name,
      ENTRY_NO: number,
      DISPLAY_ORDER: rawOrder !== '' && Number.isFinite(order) ? order : 999999,
      _ROW: i
    };
  }).filter(Boolean).sort(function(a, b) {
    return a.DISPLAY_ORDER - b.DISPLAY_ORDER || a._ROW - b._ROW;
  }).slice(0, 5);
}

/* =====================================================
   AWARDS
===================================================== */

function getAwards_(ss, cache) {
  const values = getSheetValues_(ss, CONFIG.AWARDS_SHEET, cache);
  if (values.length <= 1) return [];

  const headers = values[0];
  return values.slice(1).filter(function(row) {
    return row[0];
  }).map(function(row) {
    const obj = {};
    headers.forEach(function(h, i) { obj[h] = row[i]; });
    return obj;
  });
}

/* =====================================================
   JUDGES
===================================================== */

function getJudges_(ss, cache) {
  const values = getSheetValues_(ss, CONFIG.JUDGES_SHEET, cache);
  if (values.length <= 1) return [];

  const headers = values[0];
  return values.slice(1).filter(function(row) {
    return row[0];
  }).map(function(row) {
    const obj = {};
    headers.forEach(function(h, i) { obj[h] = row[i]; });
    if (obj.PHOTO) obj.PHOTO = getDashboardImageUrl_(obj.PHOTO);
    return obj;
  });
}

/* =====================================================
   SPONSORS
===================================================== */

function getSponsors_(ss, cache) {
  const values = getSheetValues_(ss, CONFIG.SPONSORS_SHEET, cache);
  if (values.length <= 1) return [];

  const headers = values[0].map(function(h) {
    return String(h || '').trim().toUpperCase();
  });

  return values.slice(1).filter(function(row) {
    return row[0];
  }).map(function(row) {
    const obj = {};
    headers.forEach(function(h, i) { obj[h] = row[i]; });

    if (!obj.LEVEL && obj.TIER) obj.LEVEL = obj.TIER;
    if (obj.LOGO) obj.LOGO = getDashboardImageUrl_(obj.LOGO);

    return obj;
  });
}

/* =====================================================
   IMAGE PRIMER / IMAGE URL HELPERS
===================================================== */

function primeDashboardImages_(ss, cache) {
  if (!cache) return;

  const imageMap = {};
  [
    getSheetValues_(ss, CONFIG.JUDGES_SHEET, cache),
    getSheetValues_(ss, CONFIG.SPONSORS_SHEET, cache)
  ].forEach(function(values) {
    if (values.length <= 1) return;

    const headers = app4Headers_(values);
    let index = headers.indexOf('PHOTO');
    if (index < 0) index = headers.indexOf('LOGO');
    if (index < 0) return;

    values.slice(1).forEach(function(row) {
      const id = extractDriveFileId_(row[index]);
      if (id) imageMap[id] = true;
    });
  });

  const ids = Object.keys(imageMap);
  if (!ids.length) return;

  const scriptCache = CacheService.getScriptCache();
  const missing = [];

  ids.forEach(function(id) {
    try {
      const cached = scriptCache.get('RONIN_IMG_' + id);
      if (cached) cache.images[id] = cached;
      else missing.push(id);
    } catch (e) {
      missing.push(id);
    }
  });

  if (!missing.length) return;

  const requests = missing.map(function(id) {
    return {
      url: 'https://drive.google.com/thumbnail?id=' +
        encodeURIComponent(id) + '&sz=w800',
      muteHttpExceptions: true,
      followRedirects: true
    };
  });

  let responses = [];
  try {
    responses = UrlFetchApp.fetchAll(requests);
  } catch (e) {
    console.log('Image fetch skipped: ' + e);
    return;
  }

  responses.forEach(function(response, i) {
    try {
      if (!response || response.getResponseCode() < 200 ||
          response.getResponseCode() >= 300) return;

      const blob = response.getBlob();
      const dataUrl = 'data:' +
        (blob.getContentType() || 'image/png') +
        ';base64,' + Utilities.base64Encode(blob.getBytes());

      cache.images[missing[i]] = dataUrl;

      if (dataUrl.length <= 90000) {
        scriptCache.put('RONIN_IMG_' + missing[i], dataUrl, 21600);
      }
    } catch (e) {
      console.log('Image conversion skipped: ' + e);
    }
  });
}

function getDashboardImageUrl_(imageValue) {
  const value = String(imageValue || '').trim();
  if (!value || value.indexOf('data:image/') === 0) return value;

  const id = extractDriveFileId_(value);
  if (!id) return value;

  return 'https://drive.google.com/thumbnail?id=' +
    encodeURIComponent(id) + '&sz=w800';
}

function getSponsorLogoDataUrl_(logoValue, cache) {
  return getDashboardImageUrl_(logoValue);
}

function extractDriveFileId_(value) {
  const text = String(value || '').trim();
  let match = text.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (match && match[1]) return match[1];

  match = text.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (match && match[1]) return match[1];

  if (/^[a-zA-Z0-9_-]{20,}$/.test(text)) return text;
  return '';
}

function normalizeDriveImageUrl_(url) {
  const value = String(url || '').trim();
  if (!value) return '';

  const id = extractDriveFileId_(value);
  if (!id) return value;

  return 'https://drive.google.com/thumbnail?id=' +
    encodeURIComponent(id) + '&sz=w2000';
}

/* =====================================================
   ENTRY SEARCH
===================================================== */

function searchEntry(entryNo) {
  const ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  const sheet = ss.getSheetByName(CONFIG.MAIN_SHEET);
  if (!sheet) return null;

  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return null;

  const headers = app4Headers_(values);
  const entryIndex = app4EntryNumberIndex_(headers);
  if (entryIndex < 0) return null;

  const wanted = normalizeApp4Value_(entryNo);
  if (!wanted) return null;

  const matches = values.slice(1).filter(function(row) {
    return normalizeApp4Value_(row[entryIndex]) === wanted;
  });

  // Do not return an arbitrary record when entry numbers are duplicated.
  if (matches.length !== 1) return null;

  const result = {};
  values[0].forEach(function(h, i) { result[h] = matches[0][i]; });
  return result;
}

/* =====================================================
   NOW JUDGING
===================================================== */

function getNowJudging_(ss, cache) {
  const values = getSheetValues_(ss, CONFIG.MAIN_SHEET, cache);
  if (values.length <= 1) return [];

  const headers = app4Headers_(values);
  const entryIndex = app4EntryNumberIndex_(headers);
  const categoryIndex = app4EntryCategoryIndex_(headers);
  const playerIndex = app4PlayerIndex_(headers);
  const handlerIndex = app4HandlerIndex_(headers);
  const statusIndex = app4Index_(headers, ['STATUS']);

  if (entryIndex < 0 || statusIndex < 0) return [];

  return values.slice(1).filter(function(row) {
    return normalizeApp4Value_(row[statusIndex]) === 'JUDGING';
  }).map(function(row) {
    return {
      ENTRY_NO: row[entryIndex] || '',
      CATEGORY: categoryIndex >= 0 ? row[categoryIndex] || '' : '',
      PLAYER: playerIndex >= 0 ? row[playerIndex] || '' : '',
      HANDLER: handlerIndex >= 0 ? row[handlerIndex] || '' : '',
      STATUS: 'JUDGING'
    };
  });
}

/* =========================================================
 * GITHUB PAGES TEST API — PUBLIC READ-ONLY WRAPPER
 * NEW ISOLATED PROJECT ONLY — DO NOT REPLACE APP #4 CODE.GS
 * No sheet writes, no admin API, and no arbitrary function execution.
 * ========================================================= */
function doGet(e) {
  var p = e && e.parameter ? e.parameter : {};
  var callback = String(p.callback || '');
  // JSONP deliberately supports GitHub Pages <script src> without CORS.
  if (!/^ronin4cb_[A-Za-z0-9_]{1,80}$/.test(callback)) {
    return ContentService.createTextOutput('Invalid callback')
      .setMimeType(ContentService.MimeType.TEXT);
  }
  var payload;
  try {
    var method = String(p.method || '');
    var args = JSON.parse(String(p.args || '[]'));
    if (!Array.isArray(args) || args.length > 2) throw Error('Invalid arguments');
    switch (method) {
      case 'getDashboardCriticalData':
        payload = getDashboardCriticalData();
        payload.settings = ronin4PublicSettings_(payload.settings);
        break;
      case 'getDashboardSecondaryData':
        payload = getDashboardSecondaryData();
        payload.judges = ronin4PublicObjects_(payload.judges, ['NAME','TITLE','TYPE','PHOTO','ROLE','POSITION']);
        payload.sponsors = ronin4PublicObjects_(payload.sponsors, ['NAME','SPONSOR','LEVEL','TIER','LOGO','TYPE']);
        break;
      case 'getDashboardResultsData':
        payload = getDashboardResultsData();
        break;
      case 'getDashboardData':
        // Index.html uses this older call only for announcement settings.
        var ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
        payload = {settings: ronin4PublicSettings_(getSettings_(ss, {sheets:{},images:{}}))};
        break;
      case 'getCategoryEntries':
        payload = getCategoryEntries(
          ronin4SafeCategory_(args[0]), ronin4SafeCategory_(args[1]));
        break;
      case 'getOfficialCategoryResults':
        payload = getOfficialCategoryResults(
          ronin4SafeCategory_(args[0]), ronin4SafeCategory_(args[1]));
        break;
      case 'searchEntry':
        var number = String(args[0] || '').trim().toUpperCase();
        if (!/^[A-Z0-9-]{1,32}$/.test(number)) { payload = null; break; }
        var entry = searchEntry(number);
        payload = entry ? ronin4PublicObject_(entry, [
          'TANK_NO','ENTRY_NO','ENTRY_NUMBER','CATEGORY','CATEGORY_NAME',
          'CATEGORY_CODE','PLAYER','HANDLER','STATUS','PLACE','RANK','POSITION'
        ]) : null;
        break;
      default:
        throw Error('Unsupported public method');
    }
    payload = {ok:true, result:payload};
  } catch (err) {
    console.error('App #4 Public Test API: ' + err);
    payload = {ok:false, error:'Public data request unavailable'};
  }
  var result = callback + '(' + JSON.stringify(payload)
    .replace(/</g,'\\u003c')
    .replace(/\u2028/g,'\\u2028')
    .replace(/\u2029/g,'\\u2029') + ');';
  return ContentService.createTextOutput(result)
    .setMimeType(ContentService.MimeType.JAVASCRIPT);
}
function ronin4SafeCategory_(v) {
  var s = String(v || '').trim();
  if (s.length > 160 || /[<>]/.test(s)) throw Error('Invalid category');
  return s;
}
function ronin4PublicObject_(data, names) {
  var out = {};
  if (!data || typeof data !== 'object') return out;
  names.forEach(function(name) {
    if (Object.prototype.hasOwnProperty.call(data,name)) out[name] = data[name];
  });
  return out;
}
function ronin4PublicObjects_(rows, names) {
  return Array.isArray(rows) ? rows.map(function(row) {
    return ronin4PublicObject_(row, names);
  }) : [];
}
function ronin4PublicSettings_(settings) {
  return ronin4PublicObject_(settings, [
    'BANNER_URL','EVENT_DATE','VENUE','EVENT_NAME','EVENT_SUBTITLE','EVENT_TAGLINE'
  ]);
}
