---
title: Limites de uso no GNOME Shell
summary: Como a extensão gnome-provider-limits reúne vários assistentes de programação em um indicador e distingue as janelas de uso de cada provedor.
---

## Um indicador, vários prazos

O limite da sessão e o limite semanal respondem a perguntas diferentes. A extensão mostra uma leitura compacta na barra superior e reúne as demais janelas e os horários de renovação em um painel. Cada pessoa escolhe os provedores, os dados visíveis e a ordem de exibição.

## De onde vêm as leituras

Cada provedor tem seu próprio módulo de leitura. A [implementação documentada](https://github.com/FranciscoKnebel/gnome-provider-limits/blob/599020784aac19f3741fad30a5e30fd209034867/README.md) consulta APIs dos provedores e, quando disponíveis, fontes locais alternativas. O módulo do Codex pode ler um banco SQLite. O do Claude pode recorrer à CLI. A interface exibe ambos sem precisar conhecer a forma de consulta de cada fonte.

## Atualização do painel

Durante o uso ativo, a extensão verifica se houve mudanças a cada 10 segundos. Quando os valores se estabilizam, o intervalo passa para 120 segundos. Isso mantém o painel atualizado durante a sessão e reduz as consultas repetidas nos períodos de pouca atividade.
