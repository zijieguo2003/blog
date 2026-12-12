---
title: "Paper Review-Alibaba’s Piccolo: How Did a Training Setback Shape the Next Experiment?"
description: "An arts score fell from 55.19 to 52.66. The research agents went back to the original model and designed two new runs. What carried over?"
tags: ["RSI", "Piccolo", "Paper Review"]
categories: ["Technology"]
date: 2026-12-13T00:00:00+08:00
lastmod: 2026-12-13T00:00:00+08:00
companion: cross-entropy
math: true
paper:
  title: "Piccolo: Co-Evolving Decision Models and Data through Recursive Self-Improvement"
  authors: "Zhenqing Ling et al."
  institution: "Alibaba"
  date: "2026-11-18"
  url: "https://arxiv.org/abs/2611.24651v1"
  code: "https://github.com/agentscope-ai/Piccolo"
  project: "https://decisionplayground.agentscope.io/piccolo.html"
---

{{< paper >}}

> **TL;DR** If a training run produces a worse model and you discard its weights, what was the run worth? Piccolo’s research agents traced a regression back to the training examples and used that clue to design a controlled comparison. All three runs inherited the same initial weights. The last two also inherited a lesson from the first.

## How much can an average hide?

Imagine a data cleaning assistant deciding whether to keep a record of uncertain origin, drop it, or send it for review. A decision model like Piccolo assigns probabilities to the available choices. Comparing its predictions across runs lets us see which decisions it fixed and which ones it started getting wrong.

In [Figure 5](https://arxiv.org/html/2611.24651v1#S3.F5), research agents trained M1 from an existing model, M0, using a mix of replayed examples and newly retrieved material. The overall development score slipped from 65.83 to 65.56. A lab notebook might easily compress that 0.27-point change into “little improvement.”

On arts questions, the score fell from 55.19 to 52.66, a **2.53-point drop**. The agents joined the tagged questions back to the training records. Arts accounted for just **3.1%** of the questions in the run. That gave them a hypothesis they could test. Would replacing some of the extra knowledge questions with arts questions recover some of the lost performance?

{{< figure src="penguin.webp" alt="A penguin with round glasses traces three branches from M0. M1 reveals a regression, and M2 and M3 test two supplements." caption="Follow the three arrows to see where the weights came from. Then ask what suggested the comparison between M2 and M3." >}}

## Why start again from M0?

Training M1 on extra arts examples would tell us whether we could repair that particular model. To ask which data recipe we would choose if we ran the experiment again, we can hold the starting weights fixed.

Both follow-up runs started from M0 with the same 4,608 replay groups, learning rate and random seed. Each had room for 512 additional groups. M2 spent the entire allowance on knowledge groups. M3 gave half the slots to arts. “Knowledge only” describes the supplement. The replay pool still contained arts questions.

| Model | Training recipe | Overall | Arts |
|---|---|---:|---:|
| M0 | Starting model | 65.83 | 55.19 |
| M1 | First retrieval run | 65.56 | 52.66 |
| M2 | 512 extra knowledge groups | 65.59 | 54.05 |
| M3 | 256 extra groups each of knowledge and arts | 65.89 | 54.75 |

The same score of 54.75 answers two questions, depending on the reference point.

$$
54.75-54.05=+0.70,\qquad 54.75-55.19=-0.44.
$$

M3 beat its paired control M2 by 0.70 points on arts and 0.30 overall. It still trailed M0 by 0.44 on arts. Even after choosing to keep M3, the team had a concrete gap to carry into the next experiment.

{{< figure src="iteration.png" alt="Figure 5 from Piccolo with development scores, training question counts and research records for M0 through M3." caption="Figure 5 from Ling et al. (2026). Zoom in to compare group counts and question counts in D2a and D2b." >}}

## Where does the recursion happen?

[Section 3](https://arxiv.org/html/2611.24651v1#S3) calls everything available to the next experiment the research state $\mathcal R_t$. Imagine opening the lab notebook and finding the available checkpoints, data pool, past comparisons, working hypotheses and remaining compute budget.

$$
\mathcal R_{t-1} \xrightarrow{\text{propose}} \psi_t
\xrightarrow{\text{experiment}} (m_t, f_t, c_t)
\xrightarrow{\text{diagnose}} \mathcal R_t
$$

This is a simplified rendering of Equation (4). The proposal $\psi_t$ specifies the starting checkpoint, intervention and comparator. Running it produces a model $m_t$, feedback $f_t$ and cost $c_t$. The next agent sees M1’s scores together with a diagnosis that low arts coverage warrants a mixture experiment.

Trace the **weights** and both M2 and M3 lead back to M0. Trace the **experimental design** and both lead to the diagnosis of M1. Human researchers set priorities and review major changes. The recursive step we can observe here is the research process using its own results to revise the next choice.

## Which feedback should drive the next run?

On a separate set of 341 fixed workflow questions, mean KL fell from 0.66 to 0.64 while the model got 13 fewer decisions right on net. One possible explanation is that correct predictions grew more confident while some borderline decisions tipped the wrong way. [Table 1](https://arxiv.org/html/2611.24651v1#S3.T1) reports the aggregate result. The [cross-entropy derivation]({{< relref "/posts/cross-entropy" >}}) walks through a numerical example.

The workflow bucket’s share subsequently fell from 5.36% to 5.14%. Compare that with the arts experiment, where the agents tried increasing coverage. Declining performance alone gives little guidance on which way to move. Which questions flipped? How often did that kind of question appear in training? What would extra examples displace?

## Would a random swap have worked too?

Curating examples costs time. One way to price the diagnosis is to give two selection strategies the same replacement budget. In an early recipe, the authors replaced 10% of the data. A matched random swap scored 54.45 on the development set. Using held-out feedback and semantic labels to target coverage gaps scored 56.56, a **2.11-point advantage**. [Section 4.2, D1](https://arxiv.org/html/2611.24651v1#S4.SS2)

D2 in the same section illustrates a trade-off. Public Text rose from 67.36 with the fixed recipe to 67.93 after rebalancing, then fell to 66.98 when filtering was added. That last branch scored 84.58 on Harness and 82.20 on Data. Choosing a branch requires specifying which capability matters most and how much regression elsewhere is acceptable.

## My reading and an open experiment

The unit I keep coming back to in Figure 5 is the *group*. M2 trained on 5,824 questions and M3 on 6,720. Equal group counts left M3 with **896 extra questions**. Preserving whole groups keeps their supervision intact, but the amount of training material varies with the recipe.

I would conclude that the balanced recipe beat the knowledge-only supplement in this comparison. To estimate the contribution of arts coverage alone, I would also match training volume and repeat the experiment across seeds.

Here is the comparison I would most like to run. Give two teams of research agents the same starting models, data pool and compute budget. One team gets the full diagnoses from earlier runs. The other sees only the scores. **Which team needs fewer experiments to recover arts performance on an independent evaluation set while preserving the overall score?** That test of research memory remains an open question.
