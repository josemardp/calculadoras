/* Motor comum das calculadoras de lista (churrasco, festa e as próximas).
   Cada página só diz quais campos lê e como calcula. Este arquivo cuida de
   ler os números, montar a lista com caixinhas, salvar no aparelho, mostrar
   o progresso e copiar ou compartilhar a lista. */
(function(){
  var Calc = {};

  /* ---------- Formatação ---------- */

  function virgula(n, casas){
    return n.toFixed(casas).replace('.', ',');
  }

  // Peso em gramas, arredondado para cima no passo dado (padrão 100 g).
  Calc.peso = function(gramas, passo){
    passo = passo || 100;
    var g = Math.ceil(gramas / passo) * passo;
    if(g < 1000) return g + ' g';
    var kg = g / 1000;
    return (kg % 1 === 0 ? String(kg) : virgula(kg, kg * 10 % 1 === 0 ? 1 : 2)) + ' kg';
  };

  // Volume em mililitros, mostrado em litros com uma casa.
  Calc.litros = function(ml){
    var l = Math.ceil(ml / 500) / 2;      // arredonda para cima de meio em meio litro
    return (l % 1 === 0 ? String(l) : virgula(l, 1)) + ' L';
  };

  // "3 latas", "1 lata"
  Calc.un = function(n, um, varios){
    return n + ' ' + (n === 1 ? um : varios);
  };

  Calc.cima = function(n){ return Math.ceil(n - 1e-9); };

  /* ---------- Armazenamento (tolerante a navegador que bloqueia) ---------- */

  Calc.ler = function(chave, padrao){
    try{
      var v = JSON.parse(localStorage.getItem(chave) || 'null');
      return v === null ? padrao : v;
    }catch(e){ return padrao; }
  };
  Calc.gravar = function(chave, valor){
    try{ localStorage.setItem(chave, JSON.stringify(valor)); }catch(e){}
  };

  /* ---------- Página de lista calculada ---------- */
  /* opts = {
       chave:    'calc-churrasco-v1',
       tipo:     'churrasco',            // vai para o histórico na nuvem (mala, churrasco ou festa)
       titulo:   'Churrasco',
       numeros:  ['in-adultos', ...],   // ids de <input type=number>
       opcoes:   ['in-longo', ...],     // ids de <input type=checkbox>
       calcular: function(v){ return { resumo:'texto', grupos:[{id,titulo,nota,itens:[{id,label,tag}]}] }; }
     } */
  Calc.lista = function(opts){
    var el = function(id){ return document.getElementById(id); };
    var estado = Calc.ler(opts.chave, { entradas:{}, marcados:{} });
    estado.entradas = estado.entradas || {};
    estado.marcados = estado.marcados || {};
    var ultimo = null;

    (opts.numeros || []).forEach(function(id){
      if(estado.entradas[id] !== undefined) el(id).value = estado.entradas[id];
    });
    (opts.opcoes || []).forEach(function(id){
      if(estado.entradas[id] !== undefined) el(id).checked = !!estado.entradas[id];
    });

    function lerEntradas(){
      var v = {};
      (opts.numeros || []).forEach(function(id){
        var n = Math.max(0, parseFloat(String(el(id).value).replace(',', '.')) || 0);
        v[id.replace(/^in-/, '')] = n;
        estado.entradas[id] = n;
      });
      (opts.opcoes || []).forEach(function(id){
        v[id.replace(/^in-/, '')] = el(id).checked;
        estado.entradas[id] = el(id).checked;
      });
      return v;
    }

    function salvar(){ Calc.gravar(opts.chave, estado); }

    function item(it){
      var wrap = document.createElement('label');
      wrap.className = 'item';
      var input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = !!estado.marcados[it.id];
      var box = document.createElement('span');
      box.className = 'box';
      box.setAttribute('aria-hidden', 'true');
      var text = document.createElement('span');
      text.className = 'text';
      text.textContent = it.label;
      if(it.tag){
        var tag = document.createElement('span');
        tag.className = 'tag';
        tag.textContent = it.tag;
        text.appendChild(tag);
      }
      wrap.appendChild(input);
      wrap.appendChild(box);
      wrap.appendChild(text);
      input.addEventListener('change', function(){
        estado.marcados[it.id] = input.checked;
        salvar();
        progresso();
        registrar('marca');
      });
      return wrap;
    }

    function desenhar(res){
      var raiz = el('grupos');
      raiz.innerHTML = '';
      res.grupos.forEach(function(g){
        var itens = g.itens.filter(function(i){ return i && i.tag !== null && i.tag !== '0'; });
        if(!itens.length) return;
        var sec = document.createElement('section');
        sec.className = 'group' + (g.critico ? ' critical' : '');
        var h = document.createElement('h2');
        h.textContent = g.titulo;
        sec.appendChild(h);
        if(g.nota){
          var p = document.createElement('p');
          p.className = 'group-note';
          p.textContent = g.nota;
          sec.appendChild(p);
        }
        itens.forEach(function(i){ sec.appendChild(item(i)); });
        raiz.appendChild(sec);
      });
      el('resumo').innerHTML = res.resumo || '';
    }

    // Guarda no histórico da nuvem (nuvem.js). modo: 'calculo' (clicou em Calcular) ou 'marca'.
    function registrar(modo){
      if(!window.Nuvem || !opts.tipo || !ultimo || !ultimo.grupos.length) return;
      var titulo = opts.titulo + (ultimo.resumoTexto ? ': ' + ultimo.resumoTexto : '');
      Nuvem.registrar(opts.tipo, titulo, estado.entradas, modo);
    }

    // modo vazio = só desenhar (abrir a página); com modo, também vai para o histórico.
    function calcular(modo){
      var res = opts.calcular(lerEntradas());
      ultimo = res;
      desenhar(res);
      salvar();
      progresso();
      if(modo) registrar(modo);
    }

    function progresso(){
      var boxes = Array.prototype.slice.call(document.querySelectorAll('#grupos .item input'));
      var feitos = boxes.filter(function(b){ return b.checked; }).length;
      el('fill').style.width = (boxes.length ? feitos / boxes.length * 100 : 0) + '%';
      el('progressLabel').textContent = feitos + ' de ' + boxes.length + ' na sacola';
      var t = el('toggleDone');
      if(!feitos){ t.hidden = true; return; }
      t.hidden = false;
      var aberto = document.body.classList.contains('show-done');
      t.setAttribute('aria-expanded', aberto ? 'true' : 'false');
      el('toggleDoneLabel').textContent = aberto
        ? 'Esconder os marcados'
        : (feitos === 1 ? 'Ver o 1 marcado' : 'Ver os ' + feitos + ' marcados');
    }

    function textoLista(){
      if(!ultimo) return '';
      var linhas = ['*' + opts.titulo + '*'];
      if(ultimo.resumoTexto) linhas.push(ultimo.resumoTexto);
      ultimo.grupos.forEach(function(g){
        var itens = g.itens.filter(function(i){ return i && i.tag !== null && i.tag !== '0'; });
        if(!itens.length) return;
        linhas.push('', '*' + g.titulo + '*');
        itens.forEach(function(i){ linhas.push('- ' + i.label + (i.tag ? ': ' + i.tag : '')); });
      });
      return linhas.join('\n');
    }

    function avisar(botao, msg){
      var antes = botao.textContent;
      botao.textContent = msg;
      setTimeout(function(){ botao.textContent = antes; }, 1800);
    }

    el('calc').addEventListener('click', function(){ calcular('calculo'); });
    el('toggleDone').addEventListener('click', function(){
      document.body.classList.toggle('show-done');
      progresso();
    });
    el('copiar').addEventListener('click', function(){
      var txt = textoLista();
      var botao = this;
      if(navigator.share){
        navigator.share({ title: opts.titulo, text: txt }).catch(function(){});
        return;
      }
      if(navigator.clipboard){
        navigator.clipboard.writeText(txt).then(function(){ avisar(botao, 'Copiado'); },
          function(){ avisar(botao, 'Não deu para copiar'); });
      }
    });
    el('limpar').addEventListener('click', function(){
      estado.marcados = {};
      salvar();
      calcular('marca');
    });

    calcular();
  };

  window.Calc = Calc;
})();
