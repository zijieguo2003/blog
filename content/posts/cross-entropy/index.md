---
title: "Deriving Cross-Entropy from First Principles"
date: 2026-12-06T00:00:00+08:00
description: "Derive cross-entropy, maximum likelihood, and the softmax gradient from surprisal. Then see how Piccolo uses loss and accuracy to diagnose training."
categories: ["Technology"]
tags: ["Post-training", "Information Theory", "Cross-Entropy", "Mathematical Derivation", "Piccolo"]
math: true
companion: piccolo
lastmod: 2026-12-13T00:00:00+08:00
---

One classifier assigns the correct answer 90% probability. Another assigns it 10%. Two models can have the same overall accuracy while assigning very different probabilities to the right answers. How should a training objective score such predictions? Starting with the intuition that a rare event is more surprising, we can derive cross-entropy, maximum likelihood, and the softmax gradient. Then we'll look at a case from Piccolo where average loss went down while the model answered fewer questions correctly.

{{< figure src="penguin-probability.webp" width="1536" height="1024" alt="Two penguins see the same outcome: a fish. The first assigned it 90% probability and the second assigned it 10%." caption="A fish turned up in both cases. Assigning that outcome 90% probability gives a log loss of about 0.105 nats. Assigning it 10% gives about 2.303 nats." >}}

We use natural logarithms $\ln$ throughout, so the unit of information is the nat. Let $q$ be the target distribution and $p_\theta$ the model's predictive distribution. The target may be the true conditional distribution, a human-provided hard label, or a teacher's soft label. It does not have to represent the true distribution.

---

## Why is information a negative logarithm? {#为什么信息量是负对数}

### What we want to measure

The less likely an event is, the more information we gain when it happens.

| Event | Probability $p$ | Information $-\ln p$ |
| :--- | ---: | ---: |
| A certain event | 1 | 0 |
| Heads on a fair coin | 0.5 | 0.693 |
| A rare event | 0.01 | 4.605 |
| A one-in-a-million event | 0.000001 | 13.816 |

Let $I(p)$ measure the information in an outcome with probability $p$. We want three properties.

1. A certain outcome conveys no information, so $I(1)=0$.
2. A less probable outcome conveys more information.
3. For independent events, the information in observing both is the sum of their individual information.

If independent events $A$ and $B$ have probabilities $p$ and $r$, respectively, then

$$
P(A,B)=pr.
$$

Additivity therefore requires

$$
I(pr)=I(p)+I(r).
$$

Set $f(t)=I(e^{-t})$ for $t\geq0$. The equation becomes

$$
f(t+s)=f(t)+f(s).
$$

Under continuity or suitable monotonicity, the only solutions have the form $f(t)=ct$. The positive constant $c$ sets the unit. Choosing $c=1$ gives natural logarithms and nats.

$$
\boxed{I(p)=-\ln p.}
$$

This quantity is called **surprisal**. Assigning a near-zero probability to an outcome that actually occurs incurs a large log loss.

---

## Entropy averages surprisal {#熵把意外程度取平均}

Surprisal describes one outcome. Entropy averages that quantity over every possible outcome.

Let $X$ have distribution $q$. The surprisal of $X=i$ is $-\ln q_i$. Taking the expectation gives

$$
\begin{aligned}
H(q)
&=\mathbb E_{X\sim q}[-\ln q(X)]\\
&=-\sum_{i=1}^{K}q_i\ln q_i.
\end{aligned}
$$

This is Shannon entropy. We use the convention $0\ln 0=0$.

For a coin with heads probability $r$,

$$
H(r)=-r\ln r-(1-r)\ln(1-r).
$$

| Heads | Tails | Entropy (nats) |
| ---: | ---: | ---: |
| 0% | 100% | 0.000 |
| 10% | 90% | 0.325 |
| 20% | 80% | 0.500 |
| 50% | 50% | 0.693 |
| 80% | 20% | 0.500 |
| 100% | 0% | 0.000 |

Differentiating with respect to $r$ gives

$$
H'(r)=\ln\frac{1-r}{r},\qquad
H''(r)=-\frac{1}{r}-\frac{1}{1-r}<0.
$$

Entropy is highest at $r=0.5$ and zero when the outcome is certain. For $K$ outcomes the maximum is $\ln K$, attained by the uniform distribution. **Entropy measures the uncertainty in a distribution itself.**

---

## How does cross-entropy score a prediction? {#交叉熵怎样给概率预测打分}

### 3.1 Why do we need two distributions?

Suppose a biased coin follows

$$
q=(0.8,0.2),
$$

but the model treats the coin as fair:

$$
p_\theta=(0.5,0.5).
$$

Outcomes occur according to $q$. The model assigns each outcome its surprisal according to $p_\theta$. To find the average cost, weight those model surprisals by the target probabilities:

$$
\begin{aligned}
H(q,p_\theta)
&=\mathbb E_{X\sim q}[-\ln p_\theta(X)]\\
&=\boxed{-\sum_{i=1}^{K}q_i\ln p_{\theta,i}}.
\end{aligned}
$$

The calculation crosses the two distributions. $q$ supplies the frequencies of the outcomes, and $p_\theta$ determines the cost the model pays for each one.

### 3.2 Why is the true probability the best prediction?

Keep $q=(0.8,0.2)$ fixed and let the model predict $p=(s,1-s)$.

$$
L(s)=-0.8\ln s-0.2\ln(1-s).
$$

Differentiating gives

$$
L'(s)=-\frac{0.8}{s}+\frac{0.2}{1-s}
=\frac{s-0.8}{s(1-s)}.
$$

The derivative vanishes at $s=0.8$. The second derivative is strictly positive throughout the interior:

$$
L''(s)=\frac{0.8}{s^2}+\frac{0.2}{(1-s)^2}>0,
$$

So $s=0.8$ is the unique minimum.

| Model prediction $p$ | Cross-entropy | Extra cost above the minimum |
| :--- | ---: | ---: |
| (0.5, 0.5) | 0.693 | 0.193 |
| (0.7, 0.3) | 0.526 | 0.026 |
| **(0.8, 0.2)** | **0.500** | **0.000** |
| (0.9, 0.1) | 0.545 | 0.044 |
| (0.99, 0.01) | 0.929 | 0.429 |

Overconfidence also costs you. When a task has genuine randomness, the population optimum with sufficient model capacity is to recover its conditional probabilities. **Cross-entropy is the model's average surprisal under the target distribution.**

---

## Maximum likelihood leads to the same loss {#最大似然怎样推到同一个损失}

We can also derive the objective from statistics. Given a training set

$$
\mathcal D=\{(x_i,y_i)\}_{i=1}^{N},
$$

we want parameters $\theta$ that give the observed labels high probability. Assuming the labels of different examples are conditionally independent given their inputs, the conditional likelihood is

$$
P_\theta(Y\mid X)=\prod_{i=1}^{N}p_\theta(y_i\mid x_i).
$$

Maximum likelihood estimation (MLE) chooses

$$
\theta^*=\arg\max_\theta\prod_{i=1}^{N}p_\theta(y_i\mid x_i).
$$

The logarithm is strictly increasing, so it preserves the maximizer and turns the product into a sum:

$$
\theta^*=\arg\max_\theta\sum_{i=1}^{N}\ln p_\theta(y_i\mid x_i).
$$

Negate the objective to turn maximization into minimization, then average over examples:

$$
\boxed{
\mathcal L(\theta)=-\frac{1}{N}\sum_{i=1}^{N}\ln p_\theta(y_i\mid x_i).
}
$$

This is the mean negative log-likelihood (NLL). Write a hard label as the one-hot target $q_{i,k}=\mathbf 1[y_i=k]$. Then

$$
-\ln p_\theta(y_i\mid x_i)
=-\sum_{k=1}^{K}q_{i,k}\ln p_\theta(k\mid x_i).
$$

Thus hard-label cross-entropy is the mean negative log-likelihood. At the population level, if $q(y\mid x)$ is the true conditional distribution, the expected NLL is

$$
\mathbb E_{x\sim q_X}\left[H(q(\cdot\mid x),p_\theta(\cdot\mid x))\right].
$$

Training uses a finite sample to approximate this expectation. Minimizing empirical cross-entropy alone offers no guarantee of recovering the true distribution or generalizing well. The information-theoretic score and the statistical likelihood nevertheless lead to the same training objective.

---

## Why is the softmax gradient prediction minus target? {#softmax-梯度为什么是预测减目标}

Suppose the model outputs logits $z=(z_1,\ldots,z_K)$ for $K$ candidates. Softmax gives

$$
p_i=\frac{e^{z_i}}{\sum_j e^{z_j}}.
$$

Cross-entropy is

$$
\mathcal L=-\sum_i q_i\ln p_i.
$$

Substituting softmax and using $\sum_i q_i=1$ gives

$$
\begin{aligned}
\mathcal L
&=-\sum_i q_i\left(z_i-\ln\sum_j e^{z_j}\right)\\
&=-\sum_i q_i z_i+\ln\sum_j e^{z_j}.
\end{aligned}
$$

Differentiate with respect to the logit $z_k$:

$$
\begin{aligned}
\frac{\partial\mathcal L}{\partial z_k}
&=-q_k+\frac{e^{z_k}}{\sum_j e^{z_j}}\\
&=\boxed{p_k-q_k}.
\end{aligned}
$$

For example, suppose A is correct, so $q=(1,0,0)$, and the model predicts $p=(0.6,0.3,0.1)$.

| Candidate | Prediction $p$ | Target $q$ | Gradient $p-q$ | Direct gradient descent on its logit |
| :--- | ---: | ---: | ---: | :--- |
| A | 0.6 | 1 | −0.4 | Increase |
| B | 0.3 | 0 | +0.3 | Decrease |
| C | 0.1 | 0 | +0.1 | Decrease |

If we optimize the logits directly, the update is

$$
z_k\leftarrow z_k-\eta(p_k-q_k).
$$

A neural network updates shared parameters through the chain rule:

$$
\nabla_\theta\mathcal L
=\sum_k(p_k-q_k)\nabla_\theta z_k.
$$

The gradient at one example's logits tells us the local training signal. A shared parameter update can affect many examples at once, and their gradients may conflict. **The difference between the predicted and target probabilities is the immediate error passed backward.**

---

## KL divergence isolates the extra cost {#kl-散度把拟合误差单独算出来}

The target distribution's own uncertainty is

$$
H(q)=-\sum_i q_i\ln q_i.
$$

Scoring the model on the same outcomes gives

$$
H(q,p)=-\sum_i q_i\ln p_i.
$$

Subtract the first quantity from the second:

$$
\begin{aligned}
H(q,p)-H(q)
&=\sum_i q_i(\ln q_i-\ln p_i)\\
&=\sum_i q_i\ln\frac{q_i}{p_i}\\
&=D_{\mathrm{KL}}(q\|p).
\end{aligned}
$$

The identity is

$$
\boxed{H(q,p)=H(q)+D_{\mathrm{KL}}(q\|p).}
$$

{{< figure src="penguin-kl-decomposition-en.webp" width="1536" height="1024" alt="The penguin shows two stacked bars. Before matching, cross-entropy 0.693 contains target entropy 0.500 and KL divergence 0.193. After matching, only target entropy 0.500 remains." caption="Use the same biased coin as above. The target probabilities are 80% and 20%, and the model initially assigns 50% to each. Its cross-entropy is about 0.693 nats. Once the model also predicts 80% and 20%, the orange segment disappears and the blue segment stays at about 0.500 nats. This is the minimum cross-entropy for this fixed target. Bar lengths are schematic." >}}

By Gibbs' inequality, $D_{\mathrm{KL}}(q\|p)\geq0$, with equality exactly when $q=p$. To see this, assume that $p_i>0$ for every $i$ where $q_i>0$:

$$
\begin{aligned}
D_{\mathrm{KL}}(q\|p)
&=-\sum_{i:q_i>0}q_i\ln\frac{p_i}{q_i}\\
&\geq\sum_{i:q_i>0}q_i\left(1-\frac{p_i}{q_i}\right)\\
&=1-\sum_{i:q_i>0}p_i\geq0,
\end{aligned}
$$

The inequality comes from $-\ln t\geq1-t$. If $q_i>0$ while $p_i=0$, the divergence is infinite. KL is asymmetric and does not satisfy the triangle inequality.

### Hard and soft targets

| | Hard target | Soft target |
| :--- | :--- | :--- |
| Target $q$ | (1, 0, 0) | (0.7, 0.2, 0.1) |
| Target entropy | 0 | 0.802 |
| Theoretical minimum CE | 0 | 0.802 |
| Theoretical minimum KL | 0 | 0 |
| Relation | CE = KL | CE − target entropy = KL |

Numerical examples, rounded:

| Target $q$ | Prediction $p$ | CE | $H(q)$ | KL |
| :--- | :--- | ---: | ---: | ---: |
| (1, 0, 0) | (0.7, 0.2, 0.1) | 0.357 | 0.000 | 0.357 |
| (0.7, 0.2, 0.1) | (0.5, 0.3, 0.2) | 0.887 | 0.802 | 0.085 |
| (0.7, 0.2, 0.1) | (0.7, 0.2, 0.1) | 0.802 | 0.802 | 0.000 |

> A one-hot label is a valid probability distribution. A perfect match to a soft label gives zero KL, while cross-entropy stays at the target entropy. With finite softmax logits, every candidate gets some probability. For a one-hot target, zero cross-entropy is usually a theoretical infimum.

---

## Cross-entropy in post-training {#交叉熵在后训练中的用法}

| Concept | Expression | Meaning |
| :--- | :--- | :--- |
| Surprisal | $-\ln p(x)$ | How surprising one outcome is |
| Entropy | $\mathbb E_q[-\ln q]$ | The target's average uncertainty |
| Cross-entropy | $\mathbb E_q[-\ln p]$ | The model's average cost on outcomes from the target |
| KL divergence | $\mathbb E_q[\ln(q/p)]$ | The extra cost of using the model instead of the target |

### How these ideas show up in practice

| Method | Connection to CE and KL |
| :--- | :--- |
| SFT | Hard-label NLL, typically computed for each supervised token in a language model |
| Knowledge distillation | Fit the student's distribution to soft labels from the teacher, often with forward KL or soft-target cross-entropy |
| KL regularization | Constrain the current policy relative to a reference policy. The direction depends on the objective |
| Probability calibration | Cross-entropy is a strictly proper scoring rule. Finite data, misspecification, and distribution shift can still cause miscalibration |
| Decision models | Fit target probabilities directly over a finite candidate set |

Minimizing cross-entropy fits the probabilities specified by the supervision. A model can fit a biased target well and still make factually incorrect predictions.

---

## How Piccolo uses loss to diagnose training {#piccolo-怎样用损失诊断训练}

> This example draws on [Piccolo: Co-Evolving Decision Models and Data through Recursive Self-Improvement](https://arxiv.org/abs/2611.24651), arXiv v1, November 18, 2026. See §§2.1–2.2, the structured feedback discussion in §3.2 and Table 1, §4.2 D2, and Appendices B.1 and D.4.

### 8.1 Candidate-level cross-entropy

At this decision interface, Piccolo reads the logits of candidate labels from the model's native LM head and renormalizes over the candidate set. Let $K$ be the number of candidates and $\tau(k)$ map each candidate to its label token:

$$
z_{\theta,k}(x)=[W_{\mathrm{LM}}h_\theta(x)]_{\tau(k)},\qquad
p_{\theta,k}(x)=\frac{e^{z_{\theta,k}(x)}}{\sum_{j=1}^{K}e^{z_{\theta,j}(x)}}.
$$

The candidate-level objective in Eq. 2 is

$$
\ell_{\mathrm{CE}}(q,p_\theta)=-\sum_{k=1}^{K}q_k\ln p_{\theta,k},
$$

$$
\ell_{\mathrm{CE}}-H(q)=D_{\mathrm{KL}}(q\|p_\theta).
$$

For a hard target $y$,

$$
\ell_{\mathrm{CE}}=-\ln p_{\theta,y},\qquad
p_{\theta,y}=e^{-\ell_{\mathrm{CE}}}.
$$

That is why hard-target CE can track the probability of the correct candidate.

| Per-question CE | Probability of the correct candidate |
| ---: | ---: |
| 2.303 | 10% |
| 0.693 | 50% |
| 0.223 | 80% |
| 0.105 | 90% |

Exponentiating negative mean loss, $e^{-\overline{\ell}}$, gives the geometric mean of the correct-candidate probabilities.

### 8.2 Why subtract target entropy for soft targets?

Imagine an agent comparing two semantic slices. The numbers below illustrate the mechanism. They are constructed for this post.

| Semantic slice | Mean target entropy | Mean KL | Mean CE |
| :--- | ---: | ---: | ---: |
| Mathematical reasoning | 0.10 | **0.40** | 0.50 |
| Open-ended decisions | 0.90 | 0.10 | **1.00** |

Ranking by raw cross-entropy puts open-ended decisions first. After subtracting target entropy, mathematical reasoning has the larger mismatch with its targets.

For one fixed target or a fixed collection of targets,

$$
\nabla_\theta D_{\mathrm{KL}}(q\|p_\theta)
=\nabla_\theta H(q,p_\theta).
$$

$$
\Delta D_{\mathrm{KL}}=\Delta H(q,p_\theta).
$$

Subtracting target entropy leaves the optimization gradient and the change in loss intact. It changes the interpretation of the **absolute** score when target distributions differ. Slices with different candidate counts, label quality, or task types still need stratified comparison. KL alone cannot put all of them on a common difficulty scale.

### 8.3 How can loss fall while accuracy falls too? {#83-为什么-loss-下降不等于-accuracy-上升}

Cross-entropy tracks continuous probabilities. Accuracy counts discrete decisions.

$$
\mathrm{Acc}=\frac1N\sum_{i=1}^{N}\mathbf1\left[\arg\max_k p_{\theta,k}(x_i)=y_i\right].
$$

CE responds whenever the probability of a correct candidate changes. Accuracy changes when a prediction crosses the decision boundary.

{{< figure src="penguin-loss-accuracy.webp" width="1536" height="1024" alt="A penguin compares a continuously moving dial and a scorecard marked correct or incorrect." caption="Think of cross-entropy as the dial and accuracy as the scorecard. The dial moves whenever the probability of the correct answer changes. The scorecard moves when an answer changes from correct to incorrect, or vice versa." >}}

Consider this constructed binary classification example.

| Example | Correct-candidate probability before | Correct-candidate probability after | Decision change |
| :--- | ---: | ---: | :--- |
| A | 0.51 | 0.49 | Correct → Incorrect |
| B | 0.51 | 0.49 | Correct → Incorrect |
| C | 0.01 | 0.90 | Incorrect → Correct |
| **Accuracy** | **66.7%** | **33.3%** | −33.3 percentage points (approx.) |
| **Mean CE / KL** | **1.984** | **0.511** | −1.473 (approx.) |

Example C improves enough to lower the mean CE. Examples A and B both cross into the wrong decision, so overall accuracy falls.

The two measures still have a mathematical connection. Piccolo Appendix B.1, Eq. 5, gives an upper bound on hard-target error. If the prediction is wrong, another candidate has at least as much probability as the correct candidate. Hence $p_y\leq1/2$ and

$$
\mathbf1[\hat y\neq y]\leq\frac{-\ln p_y}{\ln 2}.
$$

Averaging over the same set gives

$$
\mathrm{ErrorRate}\leq\min\left(1,\frac{\overline{\ell_{\mathrm{CE}}}}{\ln2}\right).
$$

The inequality bounds the error rate from above. The observed error rate can move in either direction as average CE changes.

### 8.4 What Piccolo observed in Table 1

The paper follows the same 341 hard-labeled data-processing and agent workflow questions.

| Stage | Mean KL (before → after) | Net change in correct answers | Data mixture share (before → after) |
| :--- | :--- | ---: | :--- |
| Earlier | 2.19 → 0.66 | +78 | 4.69% → 5.36% |
| Later | 0.66 → 0.64 | −13 | 5.36% → 5.14% |

Mean KL fell in both stages, and the number of correct answers declined in the second stage. With hard targets, the KL in the table is also the cross-entropy.

The agent considered both signals when adjusting the next data mixture. The mixture shares reflect joint changes to several task buckets. The table therefore cannot isolate the causal effect of changing this one share. The initial number of correct answers is unavailable, so the table gives changes in correctness rather than absolute accuracies. [Table 1 in §3.2](https://arxiv.org/html/2611.24651#S3.SS2) · [Appendix D.4](https://arxiv.org/html/2611.24651#A4.SS4)

### 8.5 From probability feedback to data changes

Piccolo aligns training trajectories, repeated inference outcomes, and data statistics by semantic slice. A slice can reflect domain, capability, data source, supervision, and candidate count.

<figure class="feedback-flow" aria-label="Piccolo’s training feedback loop">
  <ol>
    <li><strong>Record predictions</strong><span>Candidate probabilities, CE or KL, and per-question decisions</span></li>
    <li><strong>Diagnose by slice</strong><span>Compare repairs, regressions, and data coverage</span></li>
    <li><strong>Revise and verify</strong><span>Adjust data, retrain, and evaluate on a fixed question set</span></li>
  </ol>
  <figcaption>Record the results so the next round can use them to choose data and design experiments.</figcaption>
</figure>

On a fixed hard-labeled diagnostic set, let $R$ count repaired decisions and $G$ count regressions:

$$
R=\sum_i\mathbf1[\hat y_i^{\mathrm{before}}\ne y_i,\ \hat y_i^{\mathrm{after}}=y_i],
$$

$$
G=\sum_i\mathbf1[\hat y_i^{\mathrm{before}}=y_i,\ \hat y_i^{\mathrm{after}}\ne y_i],
$$

$$
\Delta\mathrm{Acc}=\frac{R-G}{N}.
$$

CE and KL measure how closely the probabilities fit the target. Repairs and regressions track changes in the chosen answers. Data statistics suggest where to investigate. The following hypotheses are possible interpretations of the paper's approach, offered here as examples.

| Signal | Possible explanation | Action to test |
| :--- | :--- | :--- |
| Low KL and high accuracy | The training set may already cover the skill | Try dropping redundant examples or adding harder ones |
| Persistently high KL and low accuracy | The capability may be weak, the examples too hard, or the labels wrong | Inspect failures and labels, then add targeted examples |
| KL declines but regressions outnumber repairs | Probability improvements and decision-boundary changes diverge | Inspect near-boundary examples, category mixtures, and replay |
| Poor coverage for a capability | A possible gap in available training data | Retrieve, synthesize, or rebalance examples for that capability |

Keep diagnostic sample IDs, inputs, targets, candidate mappings, and evaluation settings fixed across checkpoints. A rolling training-window average can also change because the mixture of examples changes, so compare it on its own terms.

### 8.6 Implications for model and data AutoResearch

Piccolo uses candidate probabilities, semantic slices, and experimental outcomes to guide model and data changes. CE and KL describe fine-grained behavior already observed. A model change may have a different effect when trained on another data recipe.

Could early loss trajectories, repairs and regressions, internal representations, or gradients predict which untested model and data combinations will work? A reliable predictor could reduce mistaken pruning and unnecessary training. This is an open research hypothesis.

---

## Formula reference {#公式速查}

$$
\begin{gathered}
I(p)=-\ln p,\qquad H(q)=-\sum_i q_i\ln q_i,\\
H(q,p)=-\sum_i q_i\ln p_i,\\
D_{\mathrm{KL}}(q\|p)=H(q,p)-H(q),\\
\frac{\partial\mathcal L_{\mathrm{CE}}}{\partial z_k}=p_k-q_k.
\end{gathered}
$$

- **Training:** Minimize CE to fit target probabilities.
- **Diagnosis:** Subtract the target entropy for soft targets to isolate the mismatch measured by KL.
- **Evaluation:** Look at KL, accuracy, repairs, regressions, and coverage together.
- **Research:** Use the observed signals to propose model and data changes that can be tested directly.

## Further reading {#接着读}

Cross-entropy differs from forward KL by the fixed target entropy. Distillation can also start with the student's distribution and take KL in the other direction. To see what each direction averages, read [From Information Theory to On-Policy Distillation: A Full Derivation]({{< relref "opd-derivation" >}}).

## References {#参考资料}

1. Ling, Z. et al. (2026). *Piccolo: Co-Evolving Decision Models and Data through Recursive Self-Improvement*. arXiv:2611.24651v1. [Abstract](https://arxiv.org/abs/2611.24651) · [HTML full text](https://arxiv.org/html/2611.24651) · [Project page](https://decisionplayground.agentscope.io/piccolo.html).
2. Shannon, C. E. (1948). *A Mathematical Theory of Communication*. Bell System Technical Journal, 27, 379–423, 623–656.
3. Kullback, S., & Leibler, R. A. (1951). *On Information and Sufficiency*. The Annals of Mathematical Statistics, 22(1), 79–86.
