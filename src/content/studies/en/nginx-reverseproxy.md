---
title: One server, several Node.js apps
summary: How nginx-reverseproxy routes each domain to a separate process and keeps HTTPS configuration in one place.
---

## Where requests go

Each Node.js application listens on a different local port. People visiting the site only need to know its domain. The nginx configuration connects the two using a separate server block for each domain.

The [example configuration](https://github.com/FranciscoKnebel/nginx-reverseproxy) maps three hostnames to three applications. Each block uses `server_name` to select a hostname and `proxy_pass` to forward the request to the matching process.

## What can change independently

An application can restart or receive an update while the others continue to serve requests. A port change needs coordination because the application and its nginx configuration must agree on the destination.

The HTTPS example puts certificate handling at the proxy. That keeps the same responsibility out of each application, while making nginx a shared dependency for all three domains.
