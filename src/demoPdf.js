function esc(s) {
  return s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function rectFillStroke(x, y, w, h, fill, stroke = [0.08, 0.08, 0.1], lw = 3) {
  return (
    `q ${lw} w ${fill[0].toFixed(3)} ${fill[1].toFixed(3)} ${fill[2].toFixed(3)} rg ` +
    `${stroke[0].toFixed(3)} ${stroke[1].toFixed(3)} ${stroke[2].toFixed(3)} RG ` +
    `${x} ${y} ${w} ${h} re B Q\n`
  );
}

function text(x, y, s, size = 18, font = 'F2', color = [0.08, 0.08, 0.1]) {
  return (
    `BT /${font} ${size} Tf ${color[0].toFixed(3)} ${color[1].toFixed(3)} ${color[2].toFixed(3)} rg ` +
    `1 0 0 1 ${x} ${y} Tm (${esc(s)}) Tj ET\n`
  );
}

function bubble(x, y, w, h, lines, font = 'F1', size = 12) {
  let out = rectFillStroke(x, y, w, h, [0.99, 0.98, 0.95], [0.08, 0.08, 0.1], 2.2);
  let cy = y + h - 22;
  for (const line of lines) {
    out += text(x + 12, cy, line, size, font, [0.1, 0.1, 0.12]);
    cy -= size + 5;
  }
  return out;
}

export function createDemoPdfBuffer() {
  const pages = [];

  // Page 1: Cover
  let p1 = '';
  p1 += rectFillStroke(0, 0, 595, 842, [0.09, 0.1, 0.13], [0.09, 0.1, 0.13], 0);
  p1 += rectFillStroke(28, 28, 539, 786, [0.14, 0.16, 0.22], [0.95, 0.92, 0.85], 4);
  p1 += rectFillStroke(48, 690, 499, 98, [0.86, 0.27, 0.24], [0.06, 0.06, 0.08], 3.5);
  p1 += text(72, 742, 'AVENTURAS DO OBSERVATORIO', 26, 'F2', [0.99, 0.97, 0.92]);
  p1 += text(72, 710, 'EDICAO #01  -  HQ DE DEMONSTRACAO', 13, 'F2', [0.99, 0.86, 0.52]);
  p1 += rectFillStroke(48, 175, 499, 492, [0.1, 0.14, 0.24], [0.06, 0.06, 0.08], 3.5);
  p1 += rectFillStroke(50, 177, 495, 160, [0.18, 0.22, 0.34], [0.18, 0.22, 0.34], 0);
  p1 += rectFillStroke(50, 177, 495, 70, [0.08, 0.09, 0.12], [0.08, 0.09, 0.12], 0);
  p1 += 'q 0.96 0.78 0.34 rg 300 500 m 360 500 360 590 300 590 c 240 590 240 500 300 500 c f Q\n';
  for (const [bx, bw, bh] of [
    [65, 55, 140],
    [130, 45, 190],
    [185, 70, 120],
    [270, 60, 210],
    [345, 50, 155],
    [410, 65, 180],
    [485, 45, 130],
  ]) {
    p1 += rectFillStroke(bx, 177, bw, bh, [0.06, 0.07, 0.1], [0.06, 0.07, 0.1], 0);
    for (let wy = 210; wy < 177 + bh - 20; wy += 26) {
      p1 += rectFillStroke(bx + 10, wy, 10, 12, [0.96, 0.82, 0.42], [0.96, 0.82, 0.42], 0);
      if (bw > 50) {
        p1 += rectFillStroke(bx + bw - 22, wy, 10, 12, [0.96, 0.82, 0.42], [0.96, 0.82, 0.42], 0);
      }
    }
  }
  p1 += rectFillStroke(48, 56, 499, 98, [0.97, 0.95, 0.89], [0.06, 0.06, 0.08], 3);
  p1 += text(68, 120, 'Teste todos os modos do Koma:', 15, 'F2', [0.08, 0.08, 0.1]);
  p1 += text(68, 96, 'Pagina unica, pagina dupla, rolagem vertical, zoom e modo manga.', 12, 'F1', [0.25, 0.25, 0.28]);
  p1 += text(68, 74, 'Use as setas do teclado ou clique nas bordas para virar a pagina!', 12, 'F1', [0.82, 0.24, 0.22]);
  pages.push(p1);

  // Page 2
  let p2 = '';
  p2 += rectFillStroke(0, 0, 595, 842, [0.96, 0.94, 0.89], [0.96, 0.94, 0.89], 0);
  p2 += rectFillStroke(34, 540, 527, 260, [0.2, 0.34, 0.52], [0.08, 0.08, 0.1], 3.5);
  p2 += rectFillStroke(36, 542, 523, 80, [0.14, 0.2, 0.3], [0.14, 0.2, 0.3], 0);
  p2 += rectFillStroke(48, 752, 235, 34, [0.98, 0.88, 0.48], [0.08, 0.08, 0.1], 2);
  p2 += text(58, 764, 'NOITE CHUVOSA NO TELHADO...', 12, 'F2');
  p2 += bubble(310, 650, 230, 82, ['Sinal captado no setor 7!', 'Parece que o sinal vem', 'da torre antiga.']);
  p2 += rectFillStroke(34, 290, 254, 232, [0.86, 0.38, 0.28], [0.08, 0.08, 0.1], 3.5);
  p2 += bubble(50, 420, 220, 84, ['Voce tem certeza?', 'Ninguem entra la faz', 'mais de dez anos!']);
  p2 += text(68, 330, 'ZAP!!', 34, 'F2', [0.99, 0.94, 0.68]);
  p2 += rectFillStroke(307, 290, 254, 232, [0.16, 0.42, 0.4], [0.08, 0.08, 0.1], 3.5);
  p2 += bubble(323, 420, 222, 84, ['Exatamente por isso.', 'Se algo ligou la dentro,', 'precisamos ver agora.']);
  p2 += rectFillStroke(34, 48, 527, 224, [0.13, 0.14, 0.19], [0.08, 0.08, 0.1], 3.5);
  p2 += rectFillStroke(50, 222, 280, 34, [0.98, 0.88, 0.48], [0.08, 0.08, 0.1], 2);
  p2 += text(60, 234, 'CINCO MINUTOS DEPOIS, NA TORRE...', 12, 'F2');
  p2 += text(370, 95, 'CLACK!', 28, 'F2', [0.96, 0.78, 0.34]);
  p2 += text(270, 20, 'PAGINA 2', 10, 'F2', [0.4, 0.4, 0.42]);
  pages.push(p2);

  // Page 3
  let p3 = '';
  p3 += rectFillStroke(0, 0, 595, 842, [0.96, 0.94, 0.89], [0.96, 0.94, 0.89], 0);
  p3 += rectFillStroke(34, 440, 254, 360, [0.92, 0.72, 0.26], [0.08, 0.08, 0.1], 3.5);
  p3 += bubble(48, 700, 224, 82, ['Olha o tamanho dessa', 'antena! Esta pulsando', 'em frequencia maxima!']);
  p3 += text(60, 500, 'BZZZZT!', 30, 'F2', [0.12, 0.12, 0.15]);
  p3 += rectFillStroke(307, 440, 254, 360, [0.24, 0.26, 0.42], [0.08, 0.08, 0.1], 3.5);
  p3 += bubble(322, 690, 224, 92, ['Nao e uma antena comum.', 'E um projetor de mapas', 'estelares antigo!']);
  p3 += rectFillStroke(34, 48, 527, 372, [0.09, 0.12, 0.2], [0.08, 0.08, 0.1], 3.5);
  for (const [sx, sy] of [
    [90, 340], [150, 290], [210, 360], [290, 310], [360, 350],
    [430, 280], [490, 340], [130, 200], [240, 230], [380, 210], [470, 190],
  ]) {
    p3 += rectFillStroke(sx, sy, 6, 6, [0.98, 0.96, 0.82], [0.98, 0.96, 0.82], 0);
  }
  p3 += bubble(60, 82, 300, 76, ['O teto inteiro virou um mapa da galaxia...', 'E tem um ponto piscando bem aqui perto.']);
  p3 += text(270, 20, 'PAGINA 3', 10, 'F2', [0.4, 0.4, 0.42]);
  pages.push(p3);

  // Page 4
  let p4 = '';
  p4 += rectFillStroke(0, 0, 595, 842, [0.96, 0.94, 0.89], [0.96, 0.94, 0.89], 0);
  p4 += rectFillStroke(34, 340, 527, 460, [0.82, 0.26, 0.24], [0.08, 0.08, 0.1], 3.5);
  p4 += rectFillStroke(54, 742, 320, 38, [0.98, 0.95, 0.88], [0.08, 0.08, 0.1], 2.5);
  p4 += text(68, 756, 'ENQUANTO ISSO, DO OUTRO LADO DA CIDADE...', 12, 'F2');
  p4 += text(105, 540, 'CONTINUA NO', 38, 'F2', [0.99, 0.96, 0.9]);
  p4 += text(105, 490, 'PROXIMO CAPITULO!', 38, 'F2', [0.99, 0.86, 0.42]);
  p4 += rectFillStroke(34, 48, 527, 270, [0.14, 0.15, 0.18], [0.08, 0.08, 0.1], 3.5);
  p4 += text(64, 245, 'FIM DA HQ DE DEMONSTRACAO', 20, 'F2', [0.99, 0.97, 0.92]);
  p4 += text(64, 205, 'Agora voce pode voltar para a Biblioteca e arrastar', 14, 'F1', [0.82, 0.8, 0.76]);
  p4 += text(64, 182, 'os seus proprios arquivos PDF de HQs ou mangas!', 14, 'F1', [0.82, 0.8, 0.76]);
  p4 += text(64, 130, 'Dicas rapidas de atalho:', 14, 'F2', [0.98, 0.82, 0.42]);
  p4 += text(64, 105, '[Setas / Espaco] Virar pagina   |   [1 / 2 / 3] Modo de leitura', 12, 'F1', [0.82, 0.8, 0.76]);
  p4 += text(64, 84, '[M] Direcao Manga (Dir -> Esq)  |   [F] Tela cheia   |   [T] Miniaturas', 12, 'F1', [0.82, 0.8, 0.76]);
  p4 += text(270, 20, 'PAGINA 4', 10, 'F2', [0.4, 0.4, 0.42]);
  pages.push(p4);

  const objs = [];
  const addObj = (body) => {
    objs.push(body);
    return objs.length;
  };

  const font1Id = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const font2Id = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');
  const pagesId = addObj('');
  const pageIds = [];

  for (const stream of pages) {
    const contentId = addObj(`<< /Length ${stream.length} >>\nstream\n${stream}endstream`);
    const pid = addObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 595 842] ` +
        `/Resources << /Font << /F1 ${font1Id} 0 R /F2 ${font2Id} 0 R >> >> ` +
        `/Contents ${contentId} 0 R >>`
    );
    pageIds.push(pid);
  }

  const kids = pageIds.map((id) => `${id} 0 R`).join(' ');
  objs[pagesId - 1] = `<< /Type /Pages /Kids [${kids}] /Count ${pageIds.length} >>`;
  const catalogId = addObj(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (let i = 0; i < objs.length; i++) {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${objs[i]}\nendobj\n`;
  }
  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;

  const bytes = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i++) {
    bytes[i] = pdf.charCodeAt(i) & 0xff;
  }
  return bytes.buffer;
}
