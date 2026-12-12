---
title: Where should a digital twin run?
summary: I studied how the placement of software components affects the time it takes a digital twin to respond to new data.
---

## Following the data

When a sensor produces a reading, the application has to receive and process it. The time that reading spends in transit is part of the response time. Moving a component closer to the sensor changes the path that the data follows.

## Comparing cloud and fog deployments

With Juliano Araujo Wickboldt and Edison Pignaton de Freitas, I co-authored [A Cloud-Fog Computing Architecture for Real-Time Digital Twins](https://arxiv.org/abs/2012.06118). In the configuration we evaluated, distributing components across fog infrastructure reduced response times. The effect depends on which components exchange data and the network paths between them.

## Digital twins for oil production

At [PeTWIN](https://www.petwin.org/), I worked with the [System and Deployment Architecture team](https://www.petwin.org/system-and-deployment-architecture/). My [2024 M.Sc. thesis](https://lume.ufrgs.br/handle/10183/276593) explores the opportunities and challenges of using cloud and edge computing for digital twins.

[Read the publications and download citations](/publications/)
