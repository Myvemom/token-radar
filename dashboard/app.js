// Token Radar's console dashboard (radar-3). It reads window.RADAR (written beside
// dashboard/ by main.ts) and renders the ranked board, a filterable table, a
// per-protocol detail view with the model's own arithmetic and the protocol's farm
// plan, the live-token view, and the calibration table the multiples come from.
// No network: every byte it shows is in data.js.
//
// The farm plan below is the same derivation main.ts writes to board.json:
// category, chains, TVL and age decide the action, the capital, the hold and every
// cost and time. No name is special-cased. The page also recomputes each row's
// implied value from the snapshot figures and checks the number board.json
// carries, so the page's code and the board's data are visibly the same arithmetic.
//
// Hash routing, for deep links and screenshots: #tab=pre|live, #q=text,
// #cat=Category, #watchlist=1, #sort=key, #dir=1|-1, #detail=<slug>.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var model = DATA.model;
  var state = { q: '', category: 'all', watchlist: false, tab: 'pre', sort: 'implied', dir: -1, selected: null };

  var usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd0.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtMult(n) { return 'x' + n.toFixed(2); }
  function fmtRatio(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return 'x' + (n >= 10 ? n.toFixed(1) : n.toFixed(2));
  }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  // The model in one function: recompute a row from the snapshot figures.
  function impliedOf(row) {
    var growth = Math.min(model.growth_cap, Math.max(model.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * model.growth_weight;
    var age = row.age_days === null || row.age_days === undefined ? model.unknown_age_days : row.age_days;
    var maturity = model.maturity_floor + (Math.min(Math.max(age, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
    return { implied: Math.max(1, Math.round(row.tvl_usd * row.multiple * growthMult * maturity)), growth: growth, growthMult: growthMult, maturity: maturity, age: age };
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  // --- the farm plan: the same derivation as lib/model.ts -------------------
  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' and keep the position open.';
    if (c.indexOf('dex') >= 0 || c.indexOf('leveraged farm') >= 0 || c.indexOf('liquidity manager') >= 0) return 'Provide $' + capital + ' of liquidity to ' + name + "'s main pool on " + chain + ' and keep the position open.';
    if (c.indexOf('yield aggregator') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('farm') >= 0) return 'Deposit $' + capital + ' of USDC into ' + name + "'s highest-yield vault on " + chain + ' and keep the shares.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and use the bridged funds in its app.';
    if (c.indexOf('liquid staking') >= 0 || c.indexOf('restak') >= 0 || c.indexOf('staking') >= 0) return 'Stake $' + capital + " of the chain's staking asset through " + name + ' and keep the receipt token.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0 || c.indexOf('options') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small hedged position.';
    if (c.indexOf('prediction') >= 0) return 'Fund your account with $' + capital + ' on ' + name + ' and place one market position.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the shares.';
    if (c.indexOf('basis') >= 0) return 'Deposit $' + capital + ' of USDC into ' + name + "'s basis vault on " + chain + ' and keep the position open.';
    if (c.indexOf('stablecoin') >= 0 || c.indexOf('algo-stables') >= 0 || c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + ' and hold it.';
    if (c.indexOf('rwa') >= 0) return 'Mint $' + capital + " of the protocol's yield-bearing asset on " + chain + ' and hold it.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy active.';
    if (c.indexOf('launchpad') >= 0) return 'Stake $' + capital + ' through ' + name + ' to qualify for launch allocations and join one sale.';
    if (c.indexOf('nft') >= 0) return 'Make one trade on ' + name + "'s marketplace on " + chain + ' and keep the receipt.';
    if (c.indexOf('payment') >= 0) return 'Send one $' + capital + ' payment through ' + name + ' on ' + chain + ' and keep the receipt.';
    if (c.indexOf('privacy') >= 0) return 'Route one shielded transaction of $' + capital + ' through ' + name + ' on ' + chain + '.';
    if (c.indexOf('index') >= 0) return 'Buy $' + capital + ' of the ' + name + ' index on ' + chain + ' and hold it.';
    if (c.indexOf('chain') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' and use it in one app on the chain.';
    if (c.indexOf('governance') >= 0) return 'Lock $' + capital + " of assets in " + name + "'s governance on " + chain + ' and cast one vote.';
    if (c.indexOf('synthetic') >= 0) return 'Mint $' + capital + ' of the synthetic asset on ' + name + ' and hold the position.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function farmSteps(p) {
    var chain = chainOf(p);
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    var action = actionFor(p, capital, chain);
    var secondChain = p.chains && p.chains.length > 1 ? p.chains[1] : null;
    var gas = capital >= 150 ? 8 : 4;
    var steps = [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
      { text: action, cost: '$' + capital + ' of capital and about $' + gas + ' of gas', time: '15 minutes to set up' },
      secondChain === null
        ? { text: "Open " + p.name + "'s own points or rewards page and confirm the wallet and the position are tracked.", cost: 'no fee to check', time: '5 minutes' }
        : { text: 'Repeat the position on ' + secondChain + ' as well, so the farm covers a second chain the protocol runs on.', cost: '$' + capital + ' of capital and about $' + gas + ' of gas', time: '15 minutes' },
      { text: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.', cost: 'about $2 of gas a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
      { text: "Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.", cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
      { text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', cost: 'nothing but the log', time: '5 minutes' },
    ];
    return steps.map(function (s) {
      var out = s.text + ' Cost: ' + s.cost + '. Time: ' + s.time + '.';
      return { text: s.text, cost: s.cost, time: s.time, full: out };
    });
  }

  // --- hash routing ----------------------------------------------------------
  function readHash() {
    var h = (location.hash || '').replace(/^#/, '');
    var parts = h ? h.split('&') : [];
    var q = {};
    parts.forEach(function (kv) {
      var i = kv.indexOf('=');
      if (i > 0) q[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1));
    });
    if (q.tab === 'live' || q.tab === 'pre') state.tab = q.tab;
    if (q.q !== undefined) state.q = q.q;
    if (q.cat !== undefined) state.category = q.cat;
    if (q.watchlist === '1') state.watchlist = true;
    if (q.watchlist === '0') state.watchlist = false;
    if (q.sort) state.sort = q.sort;
    if (q.dir === '1' || q.dir === '-1') state.dir = Number(q.dir);
    state.selected = q.detail || null;
  }
  function writeHash() {
    var kv = [];
    if (state.tab !== 'pre') kv.push('tab=' + state.tab);
    if (state.q) kv.push('q=' + encodeURIComponent(state.q));
    if (state.category !== 'all') kv.push('cat=' + encodeURIComponent(state.category));
    if (state.watchlist) kv.push('watchlist=1');
    if (state.sort !== 'implied') kv.push('sort=' + state.sort);
    if (state.dir !== -1) kv.push('dir=' + state.dir);
    if (state.selected) kv.push('detail=' + encodeURIComponent(state.selected));
    var h = kv.length ? '#' + kv.join('&') : '#';
    if (location.hash !== h) history.replaceState(null, '', h);
  }

  // --- filtering and sorting ---------------------------------------------------
  function visibleRows() {
    var q = state.q.trim().toLowerCase();
    var rows = DATA.rows.filter(function (r) {
      if (state.watchlist && !r.watchlist) return false;
      if (state.category !== 'all' && (r.category || 'Uncategorised') !== state.category) return false;
      if (q && (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var key = state.sort;
    var dir = state.dir;
    rows.sort(function (a, b) {
      var va, vb;
      if (key === 'name') { va = a.name.toLowerCase(); vb = b.name.toLowerCase(); return va < vb ? -dir : va > vb ? dir : 0; }
      if (key === 'tvl') { va = a.tvl_usd; vb = b.tvl_usd; }
      else if (key === 'growth') { va = a.change_7d === null ? -Infinity : a.change_7d; vb = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { va = a.age_days === null ? -1 : a.age_days; vb = b.age_days === null ? -1 : b.age_days; }
      else if (key === 'multiple') { va = a.multiple; vb = b.multiple; }
      else if (key === 'rank') { va = a.rank; vb = b.rank; }
      else { va = a.implied_value_usd; vb = b.implied_value_usd; }
      return (va - vb) * dir;
    });
    return rows;
  }
  function visibleLive() {
    var q = state.q.trim().toLowerCase();
    return DATA.live.filter(function (r) {
      if (state.category !== 'all' && (r.category || 'Uncategorised') !== state.category) return false;
      if (q && (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
  }

  // --- rendering ----------------------------------------------------------------
  function sortButton(label, key) {
    var arrow = state.sort === key ? (state.dir === -1 ? ' ↓' : ' ↑') : '';
    return el('button', { text: label + arrow, onclick: function () {
      if (state.sort === key) state.dir = -state.dir;
      else { state.sort = key; state.dir = key === 'name' || key === 'rank' ? 1 : -1; }
      writeHash(); render();
    } });
  }

  function renderDetail(row) {
    var calc = impliedOf(row);
    var match = calc.implied === row.implied_value_usd;
    var cal = DATA.calibration.filter(function (c) { return c.category === (row.category || 'Uncategorised'); })[0];
    var peers = DATA.live.filter(function (l) { return l.category === row.category; }).slice(0, 3);
    var steps = farmSteps(row);
    var box = el('section', { class: 'detail', id: 'detail' });
    var head = el('div', { class: 'head' },
      el('div', {},
        el('h2', {}, row.name, row.watchlist ? el('span', { class: 'badge watch', text: 'WATCHLIST' }) : null),
        el('p', { class: 'meta' }, 'Rank #' + row.rank + ' of ' + DATA.board_size + ' · ' + (row.category || 'Uncategorised') + ' · ' + (row.chains || []).join(', ') + ' · tracked since ' + (row.listed_at || 'unknown date') + ' · records no token')),
      el('button', { class: 'close', text: 'Close', onclick: function () { state.selected = null; writeHash(); render(); } }));
    box.appendChild(head);
    var grid = el('div', { class: 'grid' });
    function cell(k, v, n) { return el('div', { class: 'cell' }, el('div', { class: 'k', text: k }), el('div', { class: 'v num', text: v }), n ? el('div', { class: 'n', text: n }) : null); }
    grid.appendChild(cell('Implied value', fmtUsd(row.implied_value_usd), 'the model\u2019s claim, not a price'));
    grid.appendChild(cell('TVL', fmtUsd(row.tvl_usd), 'locked in the protocol'));
    grid.appendChild(cell('7-day growth', fmtPct(row.change_7d), row.change_7d === null ? 'not reported' : 'TVL change, 7 days'));
    grid.appendChild(cell('Age', fmtAge(row.age_days), row.age_days === null ? 'listed date unknown' : 'days tracked, no token'));
    grid.appendChild(cell('Category multiple', fmtMult(row.multiple), cal ? cal.live_n + ' qualifying live peers in ' + (row.category || 'Uncategorised') : 'fewer than two qualifying peers: overall median'));
    grid.appendChild(cell('Chains', String((row.chains || []).length), (row.chains || []).join(', ') || 'none listed'));
    box.appendChild(grid);
    var math = el('div', { class: 'math' });
    math.appendChild(document.createTextNode('implied = TVL ' + fmtUsd(row.tvl_usd) + ' x multiple ' + fmtMult(row.multiple) + ' x growth ' + calc.growthMult.toFixed(2) + ' x maturity ' + calc.maturity.toFixed(2) + ' = ' + fmtUsd(calc.implied) + '  '));
    math.appendChild(el('span', { class: match ? 'ok' : 'bad', text: match ? '✓ matches board.json' : '✗ differs from board.json (' + fmtUsd(row.implied_value_usd) + ')' }));
    box.appendChild(math);
    box.appendChild(el('h3', { text: 'Farm plan — seven steps', }));
    var ol = el('ol', { class: 'steps' });
    steps.forEach(function (s) {
      ol.appendChild(el('li', {}, el('div', { text: s.text }), el('div', { class: 'ct' }, el('b', { text: 'Cost: ' }), s.cost + ' · ', el('b', { text: 'Time: ' }), s.time)));
    });
    box.appendChild(ol);
    if (peers.length > 0) {
      var peersBox = el('div', { class: 'peers' });
      peersBox.appendChild(el('h3', { text: 'Live peers in ' + (row.category || 'Uncategorised') + ' — where the multiple comes from' }));
      var pt = el('table', {}, el('caption', { text: 'These tokens already trade; their market-cap-to-TVL ratios set the category multiple.' }));
      var thead = el('thead', {}, el('tr', {}, el('th', { text: 'Protocol' }), el('th', { text: 'Market cap' }), el('th', { text: 'TVL' }), el('th', { text: 'Mcap / TVL' })));
      pt.appendChild(thead);
      var tbody = el('tbody', {});
      peers.forEach(function (l) {
        tbody.appendChild(el('tr', {},
          el('td', { class: 'name' }, el('b', { text: l.name }), el('span', { text: l.slug })),
          el('td', { class: 'num', text: fmtUsd(l.mcap_usd) }),
          el('td', { class: 'num', text: fmtUsd(l.tvl_usd) }),
          el('td', { class: 'num', text: fmtRatio(l.mcap_usd / l.tvl_usd) })));
      });
      pt.appendChild(tbody);
      peersBox.appendChild(pt);
      box.appendChild(peersBox);
    } else {
      box.appendChild(el('p', { class: 'notes' }, el('span', { text: 'Fewer than two live-token peers in this category at or above the $50M floor: the multiple falls back to the overall median ' + fmtMult(DATA.global_median) + '.' })));
    }
    return box;
  }

  function renderTable(rows) {
    var table = el('table', {},
      el('caption', { text: state.tab === 'pre' ? 'Ranked board — pre-token protocols by implied value' : 'Live tokens — protocols whose token already trades' }));
    var headRow;
    if (state.tab === 'pre') {
      headRow = el('tr', {},
        el('th', {}, sortButton('Rank', 'rank')),
        el('th', {}, sortButton('Protocol', 'name')),
        el('th', {}, sortButton('TVL', 'tvl')),
        el('th', {}, sortButton('7d', 'growth')),
        el('th', {}, sortButton('Age', 'age')),
        el('th', {}, sortButton('Multiple', 'multiple')),
        el('th', {}, sortButton('Implied value', 'implied')));
    } else {
      headRow = el('tr', {},
        el('th', { text: 'Protocol' }),
        el('th', { text: 'Category' }),
        el('th', { text: 'TVL' }),
        el('th', { text: 'Market cap' }),
        el('th', { text: 'Mcap / TVL' }),
        el('th', { text: '7d' }));
    }
    table.appendChild(el('thead', {}, headRow));
    var tbody = el('tbody', {});
    if (state.tab === 'pre') {
      rows.forEach(function (r) {
        var tr = el('tr', { class: state.selected === r.slug ? 'sel' : '', onclick: function () { state.selected = r.slug; writeHash(); render(); } });
        tr.appendChild(el('td', { class: 'rk num', text: '#' + r.rank }));
        var nameTd = el('td', { class: 'name' }, el('b', { text: r.name }), r.watchlist ? el('span', { class: 'badge watch', text: 'WATCHLIST' }) : null, el('span', { text: (r.category || 'Uncategorised') + ' · ' + (r.chains || []).join(', ') }));
        tr.appendChild(nameTd);
        tr.appendChild(el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }));
        var g = el('td', { class: 'num ' + (r.change_7d === null ? '' : r.change_7d >= 0 ? 'up' : 'down'), text: fmtPct(r.change_7d) });
        tr.appendChild(g);
        tr.appendChild(el('td', { class: 'num', text: fmtAge(r.age_days) }));
        tr.appendChild(el('td', { class: 'num', text: fmtMult(r.multiple) }));
        tr.appendChild(el('td', { class: 'val num', text: fmtUsd(r.implied_value_usd) }));
        tbody.appendChild(tr);
      });
    } else {
      rows.forEach(function (r) {
        var tr = el('tr', {});
        tr.appendChild(el('td', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'badge live', text: 'LIVE' }), el('span', { text: r.slug })));
        tr.appendChild(el('td', { text: r.category || 'Uncategorised' }));
        tr.appendChild(el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }));
        tr.appendChild(el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }));
        tr.appendChild(el('td', { class: 'num', text: fmtRatio(r.mcap_usd === null || r.tvl_usd === 0 ? null : r.mcap_usd / r.tvl_usd) }));
        tr.appendChild(el('td', { class: 'num ' + (r.change_7d === null ? '' : r.change_7d >= 0 ? 'up' : 'down'), text: fmtPct(r.change_7d) }));
        tbody.appendChild(tr);
      });
    }
    table.appendChild(tbody);
    if (rows.length === 0) table.appendChild(el('div', { class: 'empty', text: 'No rows match this filter.' }));
    return table;
  }

  function render() {
    readHash();
    app.innerHTML = '';
    app.setAttribute('aria-busy', 'true');
    var shell = el('div', { class: 'shell' });
    var top = el('div', { class: 'top' },
      el('div', {},
        el('div', { class: 'eyebrow', text: 'Token Radar · radar-3 · snapshot ' + DATA.as_of }),
        el('h1', { text: 'Token Radar' }),
        el('p', { class: 'lede' }, 'Every protocol in the snapshot that ', el('b', { text: 'records no token' }), ', ranked by what its token would be worth if the protocol launched one today. The value is the model\u2019s claim, never a prediction that a token is coming.')),
      el('div', { class: 'stats' },
        el('div', { class: 'stat' }, el('div', { class: 'v num', text: '758' }), el('div', { class: 'k', text: 'protocols in snapshot' })),
        el('div', { class: 'stat' }, el('div', { class: 'v num', text: String(DATA.watchlist_size) }), el('div', { class: 'k', text: 'on the watchlist' })),
        el('div', { class: 'stat' }, el('div', { class: 'v num', text: String(DATA.board_size) }), el('div', { class: 'k', text: 'ranked on the board' })),
        el('div', { class: 'stat' }, el('div', { class: 'v num', text: String(DATA.live_size) }), el('div', { class: 'k', text: 'live tokens shown' }))));
    shell.appendChild(top);
    shell.appendChild(el('div', { class: 'modelbar' },
      'Model radar-3: ', el('code', { text: 'implied = TVL × category multiple × growth × maturity' }),
      ' — the multiple is the median market-cap/TVL of live-token protocols in the same category at or above the $50M floor, shrunk toward the overall median ', el('b', { text: fmtMult(DATA.global_median) }), '. Growth is the 7-day TVL change; maturity is how long the protocol has run with no token.'));
    var controls = el('div', { class: 'controls' });
    var tabs = el('div', { class: 'tabs' },
      el('button', { 'aria-pressed': String(state.tab === 'pre'), text: 'Pre-token board', onclick: function () { state.tab = 'pre'; writeHash(); render(); } }),
      el('button', { 'aria-pressed': String(state.tab === 'live'), text: 'Live tokens', onclick: function () { state.tab = 'live'; state.selected = null; writeHash(); render(); } }));
    controls.appendChild(tabs);
    var search = el('input', { type: 'search', placeholder: 'Search name, slug or category…', value: state.q, 'aria-label': 'Search protocols', oninput: function (e) { state.q = e.target.value; writeHash(); render(); } });
    controls.appendChild(search);
    var cats = [];
    DATA.rows.forEach(function (r) { var c = r.category || 'Uncategorised'; if (cats.indexOf(c) < 0) cats.push(c); });
    cats.sort();
    var select = el('select', { 'aria-label': 'Category', onchange: function (e) { state.category = e.target.value; writeHash(); render(); } },
      el('option', { value: 'all', text: 'All categories' }));
    cats.forEach(function (c) {
      var o = el('option', { value: c, text: c + ' (' + DATA.rows.filter(function (r) { return (r.category || 'Uncategorised') === c; }).length + ')' });
      if (state.category === c) o.selected = true;
      select.appendChild(o);
    });
    controls.appendChild(select);
    var chk = el('label', { class: 'chk' },
      el('input', { type: 'checkbox', checked: state.watchlist ? true : null, onchange: function (e) { state.watchlist = e.target.checked; writeHash(); render(); } }),
      'Watchlist only');
    controls.appendChild(chk);
    var count = el('span', { class: 'count', id: 'rowcount' });
    controls.appendChild(count);
    shell.appendChild(controls);

    var rows, shown;
    if (state.tab === 'pre') {
      rows = visibleRows();
      shown = rows;
      count.textContent = rows.length + ' of ' + DATA.board_size + ' rows';
    } else {
      rows = visibleLive();
      shown = rows;
      count.textContent = rows.length + ' of ' + DATA.live_size + ' live tokens';
    }
    shell.appendChild(renderTable(shown));

    if (state.tab === 'pre' && state.selected) {
      var sel = null;
      DATA.rows.forEach(function (r) { if (r.slug === state.selected) sel = r; });
      if (sel) {
        shell.appendChild(renderDetail(sel));
        setTimeout(function () { var d = document.getElementById('detail'); if (d) d.scrollIntoView({ block: 'start' }); }, 0);
      }
    }

    if (state.tab === 'pre') {
      var calib = el('section', { class: 'calib' },
        el('h2', { text: 'How the multiple is set' }),
        el('p', { class: 'notes' }, el('span', { text: 'Each category\u2019s multiple is the median market-cap/TVL of its live-token protocols at or above the $50M floor, shrunk toward the overall median ' + fmtMult(DATA.global_median) + ' with 5 pseudo-observations, clamped to x0.05–x1.50. A category with fewer than two live peers at or above the floor uses the overall median.' })));
      var ct = el('table', {}, el('caption', { text: 'Calibration — live-token peers per category' }));
      ct.appendChild(el('thead', {}, el('tr', {}, el('th', { text: 'Category' }), el('th', { text: 'Live peers' }), el('th', { text: 'Median mcap/TVL' }), el('th', { text: 'Multiple used' }))));
      var cb = el('tbody', {});
      DATA.calibration.slice(0, 14).forEach(function (c) {
        cb.appendChild(el('tr', {},
          el('td', { text: c.category }),
          el('td', { class: 'num', text: String(c.live_n) }),
          el('td', { class: 'num', text: fmtMult(c.median) }),
          el('td', { class: 'num', text: fmtMult(c.multiple) })));
      });
      ct.appendChild(cb);
      calib.appendChild(ct);
      shell.appendChild(calib);
    }

    var notes = el('section', { class: 'notes' },
      el('h2', { text: 'Method, in full' }),
      el('p', {}, 'The board covers the whole watchlist (', el('b', { text: String(DATA.watchlist_size) }), ' protocols) plus every rankable pre-token protocol below the $50M floor (', el('b', { text: String(DATA.early_size) }), ' more), for ', el('b', { text: String(DATA.board_size) }), ' rows. ', el('b', { text: String(DATA.set_aside) }), ' pre-token protocols above the floor are not ranked: the watchlist rule reads them as versioned, wrapped, staked, bridged or exchange products of tokens that already trade.'),
      el('p', {}, 'A protocol is called pre-token only because its DefiLlama record carries no token — say it ', el('code', { text: 'records no token' }), ', never that it has none. A protocol on the list may still have a token its record does not carry.'),
      el('p', {}, 'Implied value is ', el('code', { text: 'TVL × category multiple × growth × maturity' }), ', where growth is the 7-day TVL change clamped to −60%…+120% at half weight, and maturity runs from ×0.70 for a brand-new protocol to ×1.20 after four years with no token (unknown age counts as one year). The multiple comes from the live-token protocols in the same category at or above the $50M floor, as the table above shows. The same function scores every row; no name is special-cased.'),
      el('p', {}, 'Each row\u2019s farm plan is derived from its own category, chains, TVL and age: the capital, the hold and every cost and time are in the steps. Nothing here is a prediction that a token will launch, or when. Data: DefiLlama public protocol data, snapshot ' + DATA.as_of + '.'));
    shell.appendChild(notes);
    shell.appendChild(el('p', { class: 'foot', text: 'Token Radar radar-3 · board.json carries the same ' + DATA.board_size + ' rows, ranks 1–' + DATA.board_size + ', with the farm plan on every row · the dashboard renders with no network.' }));
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    window.__shotReady = true;
  }

  window.addEventListener('hashchange', function () { render(); });
  render();
})();
