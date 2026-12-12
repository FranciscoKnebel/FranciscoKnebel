---
title: Como encontrar traduções ausentes no Angular
summary: O ngx-translate-check separa o levantamento das chaves de tradução da comparação entre idiomas e código-fonte.
---

## Dois tipos de lacuna

Imagine que você adicionou um botão para concluir uma compra. Os arquivos de português e inglês podem conter exatamente as mesmas chaves, enquanto o template pede uma chave nova que falta nos dois. Comparar os idiomas entre si deixaria o problema passar.

## Uma leitura, duas comparações

O comando `files` gera um inventário em JSON. Para cada chave encontrada na aplicação, registra os arquivos e o número de ocorrências. Também lista as chaves definidas em cada arquivo de tradução.

- `diff` compara os arquivos de tradução entre si. Ele detecta, por exemplo, um rótulo que existe em inglês e falta em português.
- `diff-input` compara as referências da aplicação com as traduções. Ele consegue encontrar a chave do novo botão mesmo quando ela falta em todos os idiomas.

A ferramenta reconhece pipes nos templates e várias chamadas ao TranslateService. Uma chave montada em tempo de execução pode escapar da análise estática. A lista de arquivos ajuda a revisar o resultado.

## Créditos

[Arthur Jacobs](https://github.com/asjacobs92) propôs a ideia e eu fiz a implementação inicial. O [README do projeto](https://github.com/FranciscoKnebel/ngx-translate-check/blob/0db94b1618311c1dc9c7868c5dafd14785619834/README.md) documenta os comandos, a sintaxe aceita e as contribuições.
