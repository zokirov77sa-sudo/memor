/* Me'mor SDK — har bir biznes ilovasi ma'lumot, AI xodimlar, bot va ovoz bilan shu orqali ishlaydi. */
(function () {
  var me = document.currentScript;
  var slug = (me && me.getAttribute("data-slug")) || (location.pathname.match(/\/a\/([^/?#]+)/) || [])[1] || "";
  var base = "/api/s/" + slug;
  function post(path, body) {
    return fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); });
  }
  function sse(path, body, onEvent) {
    return fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(function (res) {
      var reader = res.body.getReader(), dec = new TextDecoder(), buf = "", last = null;
      function pump() {
        return reader.read().then(function (x) {
          if (x.done) return last;
          buf += dec.decode(x.value, { stream: true });
          var i;
          while ((i = buf.indexOf("\n\n")) >= 0) {
            var block = buf.slice(0, i); buf = buf.slice(i + 2);
            var ev = (/^event: (.*)$/m.exec(block) || [])[1];
            var data = JSON.parse((/^data: (.*)$/m.exec(block) || [])[1] || "null");
            if (ev === "done") last = data;
            if (ev === "error") throw new Error(data && data.message);
            onEvent && onEvent(ev, data);
          }
          return pump();
        });
      }
      return pump();
    });
  }

  var nf = new Intl.NumberFormat("ru-RU");
  var MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
  var fmt = {
    money: function (v, compact) {
      var n = Number(v) || 0;
      if (compact) {
        if (Math.abs(n) >= 1e9) return (n / 1e9).toFixed(1).replace(".", ",").replace(",0", "") + " mlrd";
        if (Math.abs(n) >= 1e6) return (n / 1e6).toFixed(1).replace(".", ",").replace(",0", "") + " mln";
        if (Math.abs(n) >= 1e3) return Math.round(n / 1e3) + " ming";
      }
      return nf.format(Math.round(n));
    },
    number: function (v) { return nf.format(Number(v) || 0); },
    date: function (v) { var d = new Date(v); return isNaN(d) ? String(v || "") : d.getDate() + "-" + MONTHS[d.getMonth()]; },
    ago: function (t) {
      var s = Math.round((Date.now() - t) / 1000);
      if (s < 60) return "hozirgina"; if (s < 3600) return Math.round(s / 60) + " daq oldin";
      if (s < 86400) return Math.round(s / 3600) + " soat oldin"; return Math.round(s / 86400) + " kun oldin";
    },
  };

  function entity(doc, id) { return doc.dna.entities.find(function (e) { return e.id === id; }); }
  function title(doc, r) { var e = entity(doc, r.entity); return (e && r.values[e.titleField]) || "Yozuv"; }
  function team(doc) { return (doc.dna.team && doc.dna.team.length ? doc.dna.team : (doc.agents && doc.agents.team)) || []; }
  function kpi(doc, k) {
    var rows = doc.records.filter(function (r) { return r.entity === k.entity && (!k.filterField || r.values[k.filterField] === k.filterValue); });
    if (k.op === "count") return rows.length;
    var nums = rows.map(function (r) { return Number(r.values[k.field]) || 0; });
    var sum = nums.reduce(function (a, b) { return a + b; }, 0);
    return k.op === "avg" ? (nums.length ? sum / nums.length : 0) : sum;
  }
  var DL = /muddat|topshir|yetkaz|qaytar|deadline|srok/i;
  function overdue(doc) {
    var today = new Date(new Date().toISOString().slice(0, 10)).getTime(), out = [];
    doc.dna.workflows.forEach(function (w) {
      var e = entity(doc, w.entity); if (!e) return;
      var df = e.fields.find(function (f) { return f.type === "date" && DL.test(f.id + " " + f.label); });
      var last = w.steps[w.steps.length - 1] && w.steps[w.steps.length - 1].label;
      if (!df) return;
      doc.records.forEach(function (r) {
        if (r.entity !== e.id || r.values[w.field] === last || !r.values[df.id]) return;
        var days = Math.floor((today - new Date(r.values[df.id]).getTime()) / 86400000);
        if (days > 0) out.push({ record: r, entity: e, days: days });
      });
    });
    return out.sort(function (a, b) { return b.days - a.days; });
  }

  var cache = null;
  var Memor = {
    slug: slug,
    fmt: fmt,
    entity: entity, title: title, team: team, kpi: kpi, overdue: overdue,
    load: function () { return fetch(base, { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (d) { cache = d; return d; }); },
    onChange: function (cb, ms) {
      var sig = function (d) { return [d.version, d.records.length, d.feed[0] && d.feed[0].id, d.agents && d.agents.inbox.length].join("|"); };
      var prev = cache ? sig(cache) : "";
      var id = setInterval(function () {
        if (document.hidden) return;
        Memor.load().then(function (d) { var s = sig(d); if (s !== prev) { prev = s; cb(d); } });
      }, ms || 3000);
      return function () { clearInterval(id); };
    },
    save: function (entityId, values, id) { return post("", { op: "upsert", record: { entity: entityId, values: values, id: id } }).then(function (d) { cache = d; return d; }); },
    remove: function (id) { return post("", { op: "delete", id: id }).then(function (d) { cache = d; return d; }); },
    bot: function (text, role) { return post("/bot", { text: text, role: role }); },
    ask: function (question) { return post("/ask", { question: question }); },
    agents: {
      run: function (onEvent) { return sse("/agents", { op: "run" }, onEvent); },
      decide: function (id, approve) { return post("/agents", { op: "decide", id: id, approve: !!approve }); },
    },
    speak: function (text) {
      // Odamdek ovoz: serverdagi Madina (Azure); bo'lmasa brauzerdagi o'zbekcha ovoz; u ham bo'lmasa jim
      text = String(text || "").replace(/\bmln\b/g, "million").replace(/\bmlrd\b/g, "milliard");
      if (!text) return;
      fetch("/api/tts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: text }) })
        .then(function (r) { if (!r.ok) throw 0; return r.blob(); })
        .then(function (b) { if (window.__memorAudio) window.__memorAudio.pause(); window.__memorAudio = new Audio(URL.createObjectURL(b)); return window.__memorAudio.play(); })
        .catch(function () {
          try {
            if (!("speechSynthesis" in window)) return;
            var sc = function (x) { return (/^uz/i.test(x.lang) ? 100 : /^tr/i.test(x.lang) ? 40 : 0) + (/natural|online|neural/i.test(x.name) ? 20 : 0); };
            var v = speechSynthesis.getVoices().filter(function (x) { return sc(x) >= 60; }).sort(function (a, b) { return sc(b) - sc(a); })[0];
            if (!v) return;
            var u = new SpeechSynthesisUtterance(text); u.voice = v; u.lang = v.lang;
            speechSynthesis.cancel(); speechSynthesis.speak(u);
          } catch (e) {}
        });
    },
    listen: function (o) {
      o = o || {};
      var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) { o.onError && o.onError("Bu brauzer ovozni tanimaydi"); return { stop: function () {}, supported: false }; }
      var rec = new SR(); rec.lang = "uz-UZ"; rec.interimResults = true; rec.continuous = true;
      var finalText = "";
      rec.onresult = function (e) {
        var interim = "";
        for (var i = e.resultIndex; i < e.results.length; i++) {
          if (e.results[i].isFinal) finalText += e.results[i][0].transcript + " "; else interim += e.results[i][0].transcript;
        }
        o.onText && o.onText(finalText.trim(), interim);
      };
      rec.onend = function () { o.onEnd && o.onEnd(finalText.trim()); };
      rec.onerror = function (e) { o.onError && o.onError(e.error); };
      rec.start();
      return { stop: function () { rec.stop(); }, supported: true };
    },
  };
  window.Memor = Memor;
})();
