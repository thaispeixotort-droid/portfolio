/*
 * dc-lite — a tiny runtime that renders the portfolio's page templates.
 * Each page holds a desktop and a mobile <template data-variant>, each with
 * its own <template data-head> (styles, fonts) and <script data-logic>.
 * The variant that matches the viewport is mounted; resizing across the
 * breakpoint swaps them.
 */
(function () {
  'use strict';

  var HTML_NS = 'http://www.w3.org/1999/xhtml';
  var HOLE = /\{\{\s*([^}]*?)\s*\}\}/g;
  var ONE_HOLE = /^\{\{\s*([^}]*?)\s*\}\}$/;

  /* ---------- component base ---------- */
  function DCLogic(props) {
    this.props = props || {};
    this.state = undefined;
    this.__host = null;
  }
  DCLogic.prototype.setState = function (update, cb) {
    var prev = this.state;
    var part = typeof update === 'function' ? update(this.state || {}, this.props) : update;
    if (part == null) return;
    this.state = Object.assign({}, this.state || {}, part);
    if (this.__host) this.__host.schedule(prev, cb);
  };
  DCLogic.prototype.forceUpdate = function (cb) {
    if (this.__host) this.__host.schedule(this.state, cb);
  };
  DCLogic.prototype.renderVals = function () { return {}; };
  window.DCLogic = DCLogic;

  /* ---------- hole lookup ---------- */
  function lookup(path, scope) {
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (path === 'null') return null;
    if (path === 'undefined' || path === '') return undefined;
    if (/^-?\d+(\.\d+)?$/.test(path)) return parseFloat(path);
    var q = path.match(/^(['"])(.*)\1$/);
    if (q) return q[2];
    var parts = path.split('.');
    var cur = scope[parts[0]];
    for (var i = 1; i < parts.length && cur != null; i++) cur = cur[parts[i]];
    return cur;
  }
  function interp(str, scope) {
    return str.replace(HOLE, function (_, p) {
      var v = lookup(p, scope);
      return v == null || v === false ? '' : String(v);
    });
  }

  /* ---------- template → vnodes ---------- */
  var uid = 0;
  function tid(node) { if (!node.__tid) node.__tid = 't' + (++uid); return node.__tid; }

  function build(nodes, scope, keyPrefix, out) {
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      var key = keyPrefix + tid(n);
      if (n.nodeType === 3) {
        out.push({ t: '#', k: key, v: n.nodeValue.indexOf('{{') < 0 ? n.nodeValue : interp(n.nodeValue, scope) });
        continue;
      }
      if (n.nodeType !== 1) continue;
      var tag = n.localName;
      if (tag === 'sc-for') {
        var listAttr = n.getAttribute('list') || '';
        var m = listAttr.match(ONE_HOLE);
        var list = m ? lookup(m[1], scope) : null;
        var as = n.getAttribute('as') || 'item';
        if (list && list.length) {
          for (var j = 0; j < list.length; j++) {
            var s = Object.create(scope);
            s[as] = list[j];
            s.$index = j;
            build(n.childNodes, s, key + '[' + j + ']', out);
          }
        }
        continue;
      }
      if (tag === 'sc-if') {
        var va = n.getAttribute('value') || '';
        var mm = va.match(ONE_HOLE);
        var ok = mm ? lookup(mm[1], scope) : !!va;
        if (ok) build(n.childNodes, scope, key + '?', out);
        continue;
      }
      var attrs = {};
      var ref = null;
      for (var a = 0; a < n.attributes.length; a++) {
        var at = n.attributes[a];
        var name = at.name;
        if (name.indexOf('hint-') === 0) continue;
        var raw = at.value;
        var one = raw.match(ONE_HOLE);
        var val = one ? lookup(one[1], scope) : (raw.indexOf('{{') >= 0 ? interp(raw, scope) : raw);
        if (name === 'ref') { ref = val; continue; }
        attrs[name] = val;
      }
      var kids = [];
      var src = tag === 'template' ? n.content.childNodes : n.childNodes;
      build(src, scope, key + '/', kids);
      out.push({ t: tag, ns: n.namespaceURI, k: key, a: attrs, c: kids, ref: ref });
    }
    return out;
  }

  /* ---------- vnodes → DOM ---------- */
  function evName(el, name) {
    var e = name.slice(2).toLowerCase();
    if (e === 'change') {
      var tg = el.localName, ty = (el.getAttribute('type') || '').toLowerCase();
      if ((tg === 'input' && ty !== 'checkbox' && ty !== 'radio' && ty !== 'file') || tg === 'textarea') e = 'input';
    }
    if (e === 'doubleclick') e = 'dblclick';
    return e;
  }
  function setRef(ref, el) {
    if (!ref) return;
    if (typeof ref === 'function') ref(el);
    else if (typeof ref === 'object') ref.current = el;
  }
  function applyAttrs(el, oldA, newA) {
    var k;
    for (k in oldA) if (!(k in newA)) {
      if (/^on/.test(k) && typeof oldA[k] === 'function') { el.__ev[evName(el, k)] = null; }
      else el.removeAttribute(k);
    }
    for (k in newA) {
      var v = newA[k];
      if (/^on/.test(k) && (typeof v === 'function' || v == null)) {
        var en = evName(el, k);
        if (!(en in el.__ev)) {
          (function (en) {
            el.addEventListener(en, function (e) { var f = el.__ev[en]; if (f) return f(e); });
          })(en);
        }
        el.__ev[en] = v || null;
        continue;
      }
      if ((k === 'value' || k === 'checked') && (el.localName === 'input' || el.localName === 'textarea' || el.localName === 'select')) {
        if (el[k] !== v && !(k === 'value' && String(el.value) === String(v))) el[k] = k === 'checked' ? !!v : (v == null ? '' : v);
        if (oldA[k] === undefined) el.setAttribute(k, v == null ? '' : v);
        continue;
      }
      if (k === 'muted' && el.localName === 'video') el.muted = true;
      if (typeof v === 'boolean' && (/^aria-/.test(k) || /^data-/.test(k))) v = String(v);
      if (v === false || v == null) { if (el.hasAttribute(k)) el.removeAttribute(k); continue; }
      var sv = v === true ? '' : String(v);
      if (el.getAttribute(k) !== sv) el.setAttribute(k, sv);
    }
  }
  function create(v, refs) {
    if (v.t === '#') { var tn = document.createTextNode(v.v); tn.__v = v; return tn; }
    var el = v.ns && v.ns !== HTML_NS ? document.createElementNS(v.ns, v.t) : document.createElement(v.t);
    el.__ev = {};
    el.__v = v;
    applyAttrs(el, {}, v.a);
    for (var i = 0; i < v.c.length; i++) el.appendChild(create(v.c[i], refs));
    if (v.ref) refs.push([v.ref, el]);
    return el;
  }
  function dropRefs(node) {
    if (node.__v && node.__v.ref) setRef(node.__v.ref, null);
    for (var c = node.firstChild; c; c = c.nextSibling) dropRefs(c);
  }
  function update(el, v, refs) {
    var o = el.__v;
    if (v.t === '#') { if (o.v !== v.v) el.nodeValue = v.v; el.__v = v; return; }
    applyAttrs(el, o.a, v.a);
    if (o.ref !== v.ref) { setRef(o.ref, null); if (v.ref) refs.push([v.ref, el]); }
    el.__v = v;
    patchChildren(el, v.c, refs);
  }
  function patchChildren(parent, list, refs) {
    var old = {};
    var c, i;
    for (c = parent.firstChild; c; c = c.nextSibling) if (c.__v) old[c.__v.k] = c;
    var keep = {};
    for (i = 0; i < list.length; i++) {
      var o = old[list[i].k];
      if (o && o.__v.t === list[i].t && o.__v.ns === list[i].ns) keep[list[i].k] = o;
    }
    for (c = parent.firstChild; c;) {
      var nx = c.nextSibling;
      if (!c.__v || keep[c.__v.k] !== c) { dropRefs(c); parent.removeChild(c); }
      c = nx;
    }
    for (i = 0; i < list.length; i++) {
      var v = list[i];
      var dom = keep[v.k];
      if (dom) update(dom, v, refs); else dom = create(v, refs);
      var at = parent.childNodes[i] || null;
      if (at !== dom) parent.insertBefore(dom, at);
    }
  }

  /* ---------- host: one mounted variant ---------- */
  function Host(tpl, mountEl) {
    this.tpl = tpl;
    this.root = mountEl;
    this.queued = false;
    this.prevState = undefined;
    this.cbs = [];
    var head = tpl.content.querySelector('template[data-head]');
    var logic = tpl.content.querySelector('script[data-logic]');
    var body = tpl.content.querySelector('template[data-body]');
    this.body = body.content;
    this.headNodes = [];
    var self = this;
    if (head) {
      Array.prototype.forEach.call(head.content.childNodes, function (n) {
        if (n.nodeType !== 1) return;
        var c = n.cloneNode(true);
        c.setAttribute('data-variant-head', '');
        document.head.appendChild(c);
        self.headNodes.push(c);
      });
    }
    var Comp = DCLogic;
    if (logic) {
      try { Comp = new Function('DCLogic', logic.textContent + '\n;return Component;')(DCLogic); }
      catch (e) { console.error(e); }
    }
    this.inst = new Comp({});
    this.inst.__host = this;
    this.render();
    if (this.inst.componentDidMount) this.inst.componentDidMount();
  }
  Host.prototype.render = function () {
    var vals = this.inst.renderVals() || {};
    var list = build(this.body.childNodes, vals, '', []);
    var refs = [];
    patchChildren(this.root, list, refs);
    for (var i = 0; i < refs.length; i++) setRef(refs[i][0], refs[i][1]);
  };
  Host.prototype.schedule = function (prevState, cb) {
    if (cb) this.cbs.push(cb);
    if (this.queued) return;
    this.queued = true;
    this.prevState = prevState;
    var self = this;
    Promise.resolve().then(function () {
      if (!self.inst) return;
      self.queued = false;
      var ps = self.prevState;
      self.render();
      if (self.inst.componentDidUpdate) self.inst.componentDidUpdate(self.inst.props, ps);
      var cbs = self.cbs; self.cbs = [];
      cbs.forEach(function (f) { f(); });
    });
  };
  Host.prototype.destroy = function () {
    if (this.inst && this.inst.componentWillUnmount) this.inst.componentWillUnmount();
    if (this.inst) this.inst.__host = null;
    this.inst = null;
    dropRefs(this.root);
    this.root.textContent = '';
    this.headNodes.forEach(function (n) { n.remove(); });
  };

  /* ---------- page boot ---------- */
  function boot() {
    var app = document.getElementById('app');
    var desk = document.querySelector('template[data-variant="desktop"]');
    var mob = document.querySelector('template[data-variant="mobile"]');
    var mq = window.matchMedia('(max-width: 480px)');
    var host = null, current = null;
    function pick() {
      var want = mq.matches && mob ? mob : desk;
      if (want === current) return;
      var y = window.scrollY;
      if (host) host.destroy();
      current = want;
      document.title = want.getAttribute('data-title') || document.title;
      host = new Host(want, app);
      if (y) window.scrollTo(0, 0);
      if (location.hash) {
        var t = document.getElementById(location.hash.slice(1));
        if (t) t.scrollIntoView();
      }
    }
    pick();
    if (mq.addEventListener) mq.addEventListener('change', pick); else mq.addListener(pick);
    document.documentElement.classList.add('ready');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
