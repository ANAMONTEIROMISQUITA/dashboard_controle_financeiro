const $ = (s) => document.querySelector(s);

const esc = (s) =>
  String(s ?? '').replace(/[&<>"]/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
  }[c]));

const brl = (v) =>
  (+v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const today = () => new Date().toISOString().slice(0, 10);

const PAY = ['Pix', 'Débito', 'Crédito', 'Dinheiro', 'Boleto'];

let S = {};
let view = 'inicio';
let month = today().slice(0, 7);
let charts = {};
let filt = { q: '', cat: '', type: '', from: '', to: '' };

const api = (m, u, b) =>
  fetch(u, {
    method: m,
    headers: { 'Content-Type': 'application/json' },
    body: b && JSON.stringify(b),
  })
    .then((r) => r.json())
    .catch(() => ({}));

const load = async () => {
  S = await api('GET', '/api/all');
  render();
};

const inMonth = (m) => S.transactions.filter((t) => t.date.startsWith(m));

const sum = (a, ty) =>
  a.filter((t) => t.type == ty).reduce((s, t) => s + t.amount, 0);

const byCat = (a) =>
  Object.entries(
    a
      .filter((t) => t.type == 'despesa')
      .reduce((o, t) => ((o[t.category] = (o[t.category] || 0) + t.amount), o), {})
  ).sort((a, b) => b[1] - a[1]);

const color = (n) => (S.categories.find((c) => c.name == n) || {}).color || '#bbb';

const prev = (m) => {
  let [y, o] = m.split('-').map(Number);
  o--;
  if (!o) {
    o = 12;
    y--;
  }
  return y + '-' + String(o).padStart(2, '0');
};

const monthPick = () => `<p><input type="month" value="${month}" data-act="month"></p>`;

function ask(title, fields, v = {}) {
  return new Promise((res) => {
    const d = $('#modal');
    d.innerHTML = `<form class="paper"><h3>${title}</h3>${fields
      .map(
        (f) =>
          `<label>${f.l}${
            f.o
              ? `<select name="${f.k}">${f.o
                  .map(
                    (o) =>
                      `<option ${o == v[f.k] ? 'selected' : ''}>${esc(o)}</option>`
                  )
                  .join('')}</select>`
              : `<input name="${f.k}" type="${f.t || 'text'}" step="any" value="${esc(
                  v[f.k] ?? f.d ?? ''
                )}" ${f.opt ? '' : 'required'}>`
          }</label>`
      )
      .join('')}<div class="end"><button type="button" class="btn" id="cx">cancelar</button><button class="btn pri">salvar</button></div></form>`;

    $('#cx').onclick = () => d.close();
    d.querySelector('form').onsubmit = (e) => {
      e.preventDefault();
      const o = Object.fromEntries(new FormData(e.target));
      d.close();
      res(o);
    };
    d.showModal();
  });
}

const row = (t) =>
  `<div class="row"><i style="background:${color(t.category)}"></i><span><b>${esc(
    t.description
  )}</b><small>${esc(t.category)} · ${esc(t.payment)} · ${t.date
    .split('-')
    .reverse()
    .join('/')}</small></span><em class="${t.type == 'receita' ? 'pos' : 'neg'}">${
    t.type == 'receita' ? '+' : '−'
  }${brl(t.amount)}</em><span class="acts"><button data-act="edit" data-id="${
    t.id
  }" aria-label="editar">✎</button><button data-act="del" data-id="${
    t.id
  }" aria-label="excluir">✕</button></span></div>`;

const bar = (v, max) => {
  const p = max ? (v / max) * 100 : 0;
  return `<div class="bar ${p > 100 ? 'over' : p >= 80 ? 'warn' : ''}"><div style="width:${Math.min(
    p,
    100
  )}%"></div></div>`;
};

function alerts() {
  const g = Object.fromEntries(byCat(inMonth(month)));
  return S.categories
    .filter((c) => c.monthly_limit > 0)
    .map((c) => {
      const p = ((g[c.name] || 0) / c.monthly_limit) * 100;
      return p > 100
        ? `<div class="alert">⚠ ${esc(c.name)}: você passou do limite (${brl(
            g[c.name]
          )} de ${brl(c.monthly_limit)}).</div>`
        : p >= 80
        ? `<div class="alert warn">${esc(c.name)}: já usou ${Math.round(
            p
          )}% do limite.</div>`
        : '';
    })
    .join('');
}

const V = {
  inicio() {
    const m = inMonth(month);
    const rec = sum(m, 'receita');
    const gas = sum(m, 'despesa');
    const saldo = sum(S.transactions, 'receita') - sum(S.transactions, 'despesa');

    return `${monthPick()}${alerts()}<section class="cards">
 <div class="card"><small>saldo atual</small><b>${brl(saldo)}</b></div>
 <div class="card"><small>recebido no mês</small><b class="pos">${brl(rec)}</b></div>
 <div class="card click" data-act="toggle" tabindex="0"><small>gasto no mês (clique)</small><b class="neg">${brl(
   gas
 )}</b></div>
 <div class="card"><small>economia do mês</small><b>${brl(rec - gas)}</b></div></section>
 <div id="det" class="paper" hidden style="margin-top:14px"><h3>com o que você gastou</h3>${
   byCat(m)
     .map(
       ([n, v]) =>
         `<div class="row"><i style="background:${color(n)}"></i><span>${esc(
           n
         )}</span><em>${brl(v)}</em></div>`
     )
     .join('') || '<p class="empty">Nenhum gasto neste mês.</p>'
 }</div>
 <section class="two"><div class="paper chartbox"><h3>despesas por categoria</h3><canvas id="c1"></canvas></div>
 <div class="paper"><h3>últimas movimentações</h3>${
   S.transactions
     .slice(-6)
     .reverse()
     .map(row)
     .join('') ||
   '<p class="empty">Nada por aqui ainda. Registre sua primeira movimentação.</p>'
 }<button class="btn pri" data-act="new">+ nova movimentação</button></div></section>`;
  },

  mov() {
    return `<div class="filters"><input placeholder="pesquisar..." data-f="q" value="${esc(
      filt.q
    )}"><select data-f="type"><option value="">todos os tipos</option><option>receita</option><option>despesa</option></select>
 <select data-f="cat"><option value="">todas as categorias</option>${S.categories
   .map((c) => `<option>${esc(c.name)}</option>`)
   .join('')}</select>
 <input type="date" data-f="from" value="${filt.from}"><input type="date" data-f="to" value="${
   filt.to
 }"><button class="btn pri" data-act="new">+ nova</button></div><div class="paper" id="list">${list()}</div>`;
  },

  orc() {
    const g = Object.fromEntries(byCat(inMonth(month)));
    return `${monthPick()}${alerts()}<div class="paper"><h3>limites e categorias</h3>${S.categories
      .map(
        (c) =>
          `<div style="margin-bottom:12px"><div class="row" style="border:0;padding-bottom:2px"><i style="background:${
            c.color
          }"></i><span><b>${esc(c.name)}</b><small>${
            c.monthly_limit > 0
              ? brl(g[c.name] || 0) + ' de ' + brl(c.monthly_limit)
              : 'sem limite · gasto ' + brl(g[c.name] || 0)
          }</small></span><button class="btn" data-act="limit" data-id="${
            c.id
          }">limite</button><button class="x" data-act="delcat" data-id="${
            c.id
          }" aria-label="excluir">✕</button></div>${
            c.monthly_limit > 0 ? bar(g[c.name] || 0, c.monthly_limit) : ''
          }</div>`
      )
      .join('')}<button class="btn pri" data-act="newcat">+ categoria</button></div>`;
  },

  metas() {
    return (
      `<button class="btn pri" data-act="newgoal">+ nova meta</button><br><br>` +
      (S.goals
        .map((g) => {
          const ds = S.deposits.filter((d) => d.goal_id == g.id);
          const sv = ds.reduce((s, d) => s + d.amount, 0);
          const p = Math.round((sv / g.target) * 100);
          const left = Math.max(
            1,
            Math.ceil((new Date(g.deadline) - new Date()) / 2.6e9)
          );

          return `<div class="paper"><h3>${esc(g.name)} · ${p}%</h3>${bar(
            sv,
            g.target
          )}<p>${brl(sv)} de ${brl(g.target)} · prazo ${g.deadline
            .split('-')
            .reverse()
            .join('/')}${
            sv < g.target
              ? ` · guardando ${brl((g.target - sv) / left)}/mês você chega lá`
              : ' · meta batida!'
          }</p>
 <details><summary>histórico (${ds.length})</summary>${ds
   .map(
     (d) =>
       `<div class="row"><span>${d.date
         .split('-')
         .reverse()
         .join('/')}</span><em class="pos">+${brl(d.amount)}</em></div>`
   )
   .join('')}</details>
 <button class="btn" data-act="dep" data-id="${
   g.id
 }>+ guardar</button> <button class="x" data-act="delgoal" data-id="${
   g.id
 }">excluir meta</button></div>`;
        })
        .join('') || '<p class="empty">Crie uma meta para começar a guardar.</p>')
    );
  },

  rel() {
    const a = inMonth(month);
    const b = inMonth(prev(month));
    const ga = sum(a, 'despesa');
    const gb = sum(b, 'despesa');
    const top = byCat(a)[0];
    const d = gb ? Math.round(((ga - gb) / gb) * 100) : null;

    return `${monthPick()}<div class="paper"><h3>resumo</h3><p>${
      d === null
        ? 'Sem dados do mês anterior para comparar.'
        : d <= 0
        ? `Você gastou ${Math.abs(d)}% a menos que no mês passado.`
        : `Você gastou ${d}% a mais que no mês passado.`
    }</p>
 <p>${
   top
     ? `Maior gasto: ${esc(top[0])} (${brl(top[1])}).`
     : 'Nenhum gasto registrado.'
 } Economia do mês: ${brl(sum(a, 'receita') - ga)}.</p></div>
 <section class="two"><div class="paper chartbox"><h3>mês atual × anterior</h3><canvas id="c2"></canvas></div><div class="paper chartbox"><h3>evolução do saldo</h3><canvas id="c3"></canvas></div></section>`;
  },

  extras() {
    const [y, o] = month.split('-').map(Number);
    const f = new Date(y, o - 1, 1).getDay();
    const n = new Date(y, o, 0).getDate();
    let c =
      ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
        .map((x) => `<div class="h">${x}</div>`)
        .join('') + '<div></div>'.repeat(f);

    for (let i = 1; i <= n; i++) {
      const dt = month + '-' + String(i).padStart(2, '0');
      const g = sum(
        S.transactions.filter((t) => t.date == dt),
        'despesa'
      );
      const sb = S.subs.filter((s) => +s.day == i);
      c += `<div>${i}${g ? `<br><span class="neg">${Math.round(g)}</span>` : ''}${
        sb.length
          ? `<br><span class="s" title="${esc(sb.map((s) => s.name).join(', '))}">★</span>`
          : ''
      }</div>`;
    }

    const tot = S.subs.reduce((s, x) => s + x.amount, 0);
    const dr = S.diary.find((x) => x.date == today());

    return `${monthPick()}<div class="paper"><h3>calendário financeiro</h3><div class="cal">${c}</div><small>vermelho = gastos do dia · ★ = assinatura vence</small></div>
 <div class="paper"><h3>assinaturas · ${brl(tot)}/mês</h3>${
   S.subs
     .map(
       (s) =>
         `<div class="row"><span><b>${esc(s.name)}</b><small>dia ${s.day} · ${esc(
           s.category
         )}</small></span><em>${brl(s.amount)}</em><button class="x" data-act="delsub" data-id="${
           s.id
         }">✕</button></div>`
     )
     .join('') || '<p class="empty">Nenhuma assinatura cadastrada.</p>'
 }<button class="btn pri" data-act="newsub">+ assinatura</button></div>
 <div class="paper"><h3>diário de hoje</h3><textarea id="dtxt" rows="3" style="width:100%" placeholder="Como foi seu dia com o dinheiro?">${esc(
   dr?.text
 )}</textarea><button class="btn pri" data-act="savediary">salvar</button>
 ${S.diary
   .filter((x) => x.date != today())
   .reverse()
   .slice(0, 5)
   .map(
     (x) =>
       `<div class="row"><span><small>${x.date
         .split('-')
         .reverse()
         .join('/')}</small>${esc(x.text)}</span></div>`
   )
   .join('')}</div>`;
  },
};

function list() {
  const f = filt;
  const l = S.transactions
    .filter(
      (t) =>
        (!f.q ||
          (t.description + t.category).toLowerCase().includes(f.q.toLowerCase())) &&
        (!f.type || t.type == f.type) &&
        (!f.cat || t.category == f.cat) &&
        (!f.from || t.date >= f.from) &&
        (!f.to || t.date <= f.to)
    )
    .sort((a, b) => b.date.localeCompare(a.date));

  return (
    l.map(row).join('') || '<p class="empty">Nada encontrado com esses filtros.</p>'
  );
}

const chart = (id, cfg) => {
  const e = $(id);
  if (e) charts[id] = new Chart(e, cfg);
};

const after = {
  inicio() {
    const b = byCat(inMonth(month));
    chart('#c1', {
      type: 'doughnut',
      data: {
        labels: b.map((x) => x[0]),
        datasets: [
          {
            data: b.map((x) => x[1]),
            backgroundColor: b.map((x) => color(x[0])),
            borderColor: '#15171c',
            borderWidth: 2,
          },
        ],
      },
    });
  },

  rel() {
    const a = Object.fromEntries(byCat(inMonth(month)));
    const b = Object.fromEntries(byCat(inMonth(prev(month))));
    const ns = S.categories.map((c) => c.name);

    chart('#c2', {
      type: 'bar',
      data: {
        labels: ns,
        datasets: [
          {
            label: 'anterior',
            data: ns.map((n) => b[n] || 0),
            backgroundColor: '#b8c7dd',
            borderColor: '#15171c',
            borderWidth: 2,
          },
          {
            label: 'atual',
            data: ns.map((n) => a[n] || 0),
            backgroundColor: '#d9962b',
            borderColor: '#15171c',
            borderWidth: 2,
          },
        ],
      },
    });

    let s = 0;
    const pts = [...S.transactions]
      .sort((x, y) => x.date.localeCompare(y.date))
      .map((t) => ({
        d: t.date,
        v: (s += t.type == 'receita' ? t.amount : -t.amount),
      }));

    chart('#c3', {
      type: 'line',
      data: {
        labels: pts.map((p) => p.d.split('-').reverse().join('/')),
        datasets: [
          {
            label: 'saldo',
            data: pts.map((p) => p.v),
            borderColor: '#15171c',
            backgroundColor: '#b8c7dd',
            fill: true,
            tension: 0.3,
          },
        ],
      },
    });
  },
};

function render() {
  document
    .querySelectorAll('nav button[data-v]')
    .forEach((b) => b.classList.toggle('on', b.dataset.v == view));
  Object.values(charts).forEach((c) => c.destroy());
  charts = {};
  $('#view').innerHTML = V[view]();
  (after[view] || (() => {}))();
}

async function txForm(t = {}) {
  const o = await ask(
    t.id ? 'editar movimentação' : 'nova movimentação',
    [
      { k: 'type', l: 'tipo', o: ['despesa', 'receita'] },
      { k: 'amount', l: 'valor (R$)', t: 'number' },
      { k: 'description', l: 'descrição' },
      { k: 'date', l: 'data', t: 'date', d: today() },
      { k: 'category', l: 'categoria', o: S.categories.map((c) => c.name) },
      { k: 'payment', l: 'pagamento', o: PAY },
    ],
    t
  );
  o.amount = +o.amount;
  await (t.id
    ? api('PUT', '/api/transactions/' + t.id, o)
    : api('POST', '/api/transactions', o));
  load();
}

const add = async (tb, title, fs, fix = (x) => x) => {
  const o = await ask(title, fs);
  await api('POST', '/api/' + tb, fix(o));
  load();
};

document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act],[data-v]');
  if (!b) return;

  if (b.dataset.v) {
    view = b.dataset.v;
    return render();
  }

  const a = b.dataset.act;
  const id = +b.dataset.id;
  const tx = S.transactions?.find((t) => t.id == id);

  if (a == 'toggle') $('#det').hidden = !$('#det').hidden;

  if (a == 'calm') {
    document.body.classList.toggle('calm');
    localStorage.calm = +document.body.classList.contains('calm');
    $('#calmbtn').textContent =
      localStorage.calm == 1 ? 'modo gráficos' : 'modo calmo';
  }

  if (a == 'new') txForm();
  if (a == 'edit') txForm(tx);

  if (a == 'del' && confirm('Excluir esta movimentação?')) {
    await api('DELETE', '/api/transactions/' + id);
    load();
  }

  if (a == 'newcat')
    add(
      'categories',
      'nova categoria',
      [
        { k: 'name', l: 'nome' },
        { k: 'color', l: 'cor', t: 'color', d: '#7f93b0' },
      ],
      (o) => ({ ...o, monthly_limit: 0 })
    );

  if (
    a == 'delcat' &&
    confirm('Excluir categoria? As movimentações antigas continuam salvas.')
  ) {
    await api('DELETE', '/api/categories/' + id);
    load();
  }

  if (a == 'limit') {
    const c = S.categories.find((c) => c.id == id);
    const o = await ask(
      'limite mensal · ' + c.name,
      [{ k: 'monthly_limit', l: 'valor (0 = sem limite)', t: 'number' }],
      c
    );
    await api('PUT', '/api/categories/' + id, { monthly_limit: +o.monthly_limit });
    load();
  }

  if (a == 'newgoal')
    add(
      'goals',
      'nova meta',
      [
        { k: 'name', l: 'nome' },
        { k: 'target', l: 'valor (R$)', t: 'number' },
        { k: 'deadline', l: 'prazo', t: 'date' },
      ],
      (o) => ({ ...o, target: +o.target })
    );

  if (a == 'dep')
    add(
      'deposits',
      'guardar para a meta',
      [
        { k: 'amount', l: 'valor (R$)', t: 'number' },
        { k: 'date', l: 'data', t: 'date', d: today() },
      ],
      (o) => ({ ...o, amount: +o.amount, goal_id: id })
    );

  if (a == 'delgoal' && confirm('Excluir meta e histórico?')) {
    await api('DELETE', '/api/goals/' + id);
    load();
  }

  if (a == 'newsub')
    add(
      'subs',
      'nova assinatura',
      [
        { k: 'name', l: 'nome' },
        { k: 'amount', l: 'valor (R$)', t: 'number' },
        { k: 'day', l: 'dia do vencimento', t: 'number' },
        { k: 'category', l: 'categoria', o: S.categories.map((c) => c.name) },
      ],
      (o) => ({ ...o, amount: +o.amount, day: +o.day })
    );

  if (a == 'delsub') {
    await api('DELETE', '/api/subs/' + id);
    load();
  }

  if (a == 'savediary') {
    const d = S.diary.find((x) => x.date == today());
    const o = { date: today(), text: $('#dtxt').value };
    await (d ? api('PUT', '/api/diary/' + d.id, o) : api('POST', '/api/diary', o));
    load();
  }
});

document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.dataset.f) {
    filt[t.dataset.f] = t.value;
    $('#list').innerHTML = list();
  }
  if (t.dataset.act == 'month' && t.value) {
    month = t.value;
    render();
  }
});

if (localStorage.calm == 1) {
  document.body.classList.add('calm');
  $('#calmbtn').textContent = 'modo gráficos';
}

load();
