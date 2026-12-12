---
title: Um servidor para várias aplicações Node.js
summary: Como o nginx-reverseproxy encaminha cada domínio para um processo e concentra a configuração de HTTPS no proxy.
---

## O caminho de uma requisição

Cada aplicação Node.js escuta em uma porta local diferente. Quem visita o site só precisa conhecer o domínio. A configuração do nginx liga os dois por meio de um bloco de servidor para cada domínio.

O [exemplo do projeto](https://github.com/FranciscoKnebel/nginx-reverseproxy) associa três domínios a três aplicações. Cada bloco usa `server_name` para identificar o domínio e `proxy_pass` para encaminhar a requisição ao processo correspondente.

## O que pode mudar separadamente

É possível reiniciar ou atualizar uma aplicação enquanto as outras continuam atendendo requisições. Mudar a porta exige coordenação, porque a configuração do nginx precisa apontar para a porta em que o processo está escutando.

O exemplo com HTTPS concentra os certificados no proxy. Isso evita repetir a configuração nas aplicações e torna o nginx uma dependência compartilhada pelos três domínios.
