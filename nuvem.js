/* Histórico na nuvem das calculadoras (mala, churrasco, festa).
   Usa a mesma chave de acesso do Planejar com IA: conectou num lugar, vale em todos.
   Se o aparelho não estiver conectado ou a internet cair, o cálculo fica numa fila
   no aparelho e sobe sozinho na próxima vez que a página abrir conectada. */
(function(){
  var API = 'https://calculadoras-api.josemardp.workers.dev/api/';
  var K_CHAVE = 'calc-ia-chave';        // a mesma do planejador
  var K_FILA = 'calc-nuvem-fila';
  var Nuvem = {};

  function ler(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
  function gravar(k, v){ try{ v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); }catch(e){} }

  /* ---------- Chave de acesso ---------- */
  var m = location.hash.match(/chave=([A-Za-z0-9_\-]+)/);
  if(m){ gravar(K_CHAVE, m[1]); try{ history.replaceState(null, '', location.pathname + location.search); }catch(e){} }
  var chave = ler(K_CHAVE) || (m ? m[1] : null);

  Nuvem.conectado = function(){ return !!chave; };
  Nuvem.definirChave = function(k){ chave = k; gravar(K_CHAVE, k); };
  Nuvem.desconectar = function(){ chave = null; gravar(K_CHAVE, null); };

  Nuvem.api = function(caminho, metodo, dados){
    return fetch(API + caminho, {
      method: metodo || 'GET',
      headers: { 'Authorization': 'Bearer ' + chave, 'Content-Type': 'application/json' },
      body: dados ? JSON.stringify(dados) : undefined
    }).then(function(r){
      return r.json().catch(function(){ return {}; }).then(function(j){
        if(r.status === 401){ Nuvem.desconectar(); var e = new Error(j.erro || 'Aparelho não conectado'); e.desconectado = true; throw e; }
        if(!r.ok) throw new Error(j.erro || ('Erro ' + r.status));
        return j;
      });
    });
  };

  /* ---------- Fila (nada se perde sem internet ou sem conexão) ---------- */
  function lerFila(){ try{ return JSON.parse(ler(K_FILA) || '{}') || {}; }catch(e){ return {}; } }
  function gravarFila(f){ gravar(K_FILA, Object.keys(f).length ? JSON.stringify(f) : null); }

  function enviar(id){
    var fila = lerFila(), reg = fila[id];
    if(!reg || !chave) return Promise.resolve(false);
    return Nuvem.api('calculos/' + id, 'PUT', reg).then(function(){
      var f = lerFila();
      if(f[id] === reg || JSON.stringify(f[id]) === JSON.stringify(reg)) delete f[id];
      gravarFila(f);
      return true;
    }).catch(function(){ return false; });
  }

  Nuvem.esvaziarFila = function(){
    var ids = Object.keys(lerFila());
    return Promise.all(ids.map(enviar)).then(function(){ aviso(); });
  };

  /* ---------- Foto da lista que está na tela ---------- */
  // Funciona em qualquer página que use .group > h2 e .item (mala, churrasco, festa).
  function fotografar(){
    var grupos = [];
    document.querySelectorAll('.group').forEach(function(g){
      if(g.hidden || g.hasAttribute('data-privado')) return;   // data-privado: dado de saúde, nunca sobe
      var itens = [];
      g.querySelectorAll('.item').forEach(function(it){
        var texto = it.querySelector('.text'), tag = it.querySelector('.tag'), cx = it.querySelector('input');
        if(!texto) return;
        var no = texto.childNodes[0];
        itens.push({ nome: (no ? no.nodeValue : texto.textContent).trim(), qtd: tag ? tag.textContent.trim() : '', marcado: !!(cx && cx.checked) });
      });
      if(!itens.length) return;
      var h = g.querySelector('h2');
      grupos.push({ titulo: h ? h.textContent.trim() : '', itens: itens });
    });
    return grupos;
  }

  /* ---------- Registrar ---------- */
  function novoId(){
    var a = new Uint8Array(8);
    (window.crypto || window.msCrypto).getRandomValues(a);
    return Array.prototype.map.call(a, function(b){ return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  var envio = null;

  // tipo: 'mala' | 'churrasco' | 'festa'. modo 'calculo' = clicou em Calcular (vira entrada nova
  // se os números mudaram); modo 'marca' = marcou ou desmarcou algo (atualiza a entrada atual).
  Nuvem.registrar = function(tipo, titulo, entradas, modo){
    var grupos = fotografar();
    if(!grupos.length) return;
    var kId = 'calc-nuvem-id-' + tipo, kSig = 'calc-nuvem-sig-' + tipo;
    var sig = JSON.stringify(entradas);
    var id = ler(kId);
    if(!id || (modo === 'calculo' && ler(kSig) !== sig)){ id = novoId(); gravar(kId, id); }
    gravar(kSig, sig);
    var fila = lerFila();
    fila[id] = { tipo: tipo, titulo: titulo, entradas: entradas, grupos: grupos };
    gravarFila(fila);
    clearTimeout(envio);
    envio = setTimeout(function(){ enviar(id).then(aviso); }, 700);
    aviso();
  };

  /* ---------- Aviso discreto no rodapé ---------- */
  function aviso(){
    var rodape = document.querySelector('footer.note');
    if(!rodape || /\/historico\//.test(location.pathname)) return;
    var el = document.getElementById('nuvem-aviso');
    if(!el){
      el = document.createElement('div');
      el.id = 'nuvem-aviso';
      el.style.marginTop = '.4rem';
      rodape.appendChild(el);
    }
    var pendentes = Object.keys(lerFila()).length;
    var base = location.pathname.replace(/\/(mala|churrasco|festa)\/.*$/, '/');
    var link = '<a href="' + base + 'historico/">Ver o histórico</a>';
    el.innerHTML = !chave
      ? 'Histórico desligado neste aparelho. <a href="' + base + 'historico/">Conectar</a>'
      : (pendentes ? 'Histórico: guardando na nuvem...' : 'Histórico guardado na nuvem. ' + link);
  }

  Nuvem.aviso = aviso;
  if(chave) Nuvem.esvaziarFila(); else aviso();
  document.addEventListener('DOMContentLoaded', aviso);

  window.Nuvem = Nuvem;
})();
