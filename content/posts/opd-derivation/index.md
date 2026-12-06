---
title: "From Information Theory to On-Policy Distillation: A Full Derivation"
date: 2026-05-25T11:00:00+08:00
lastmod: 2026-05-25T11:00:00+08:00
author: "ZijieGuo"
description: "Follow the direction of KL divergence from surprisal to SFT and OPD, then derive the per-token dense reward for the policy gradient."
keywords: ["On-Policy Distillation", "OPD", "Information Theory", "KL Divergence", "Policy Gradient", "Reverse KL", "Distillation", "Reinforcement Learning"]
tags: ["LLM", "Reinforcement Learning", "Distillation", "OPD", "Post-training", "Information Theory", "Mathematical Derivation"]
categories: ["Technology"]
draft: false
math: true
showToc: true
TocOpen: false
ShowReadingTime: true
ShowCodeCopyButtons: true
ShowShareButtons: true
---

> This post starts with surprisal and derives the objective behind on-policy distillation (OPD). The result gives a precise meaning to the idea of reinforcement learning with a teacher scoring each token.
>
> First we connect information theory to the direction of KL divergence. Next we see which direction appears in SFT and OPD. Finally we turn reverse KL into a policy gradient with a dense reward at each token, in six algebraic steps.
>
> For the experiments, engineering details, and comparisons with RL and SFT, see [On-Policy Distillation: Understanding SFT, RL, and OPD through Distributions]({{< relref "/posts/on-policy-distillation" >}}).

## 1. An information theory refresher and the two KL directions

The **self-information**, or **surprisal**, of an outcome $x$ is $I(x)=-\log p(x)$. Rare outcomes convey more information when they occur. Averaging over the distribution gives its **entropy**:

$$
H(X) = -\sum_x p(x)\log p(x) = \mathbb{E}_{x\sim p}[-\log p(x)]
$$

With a base-two logarithm, entropy is the theoretical lower bound in bits per outcome for coding $X$. Optimal source coding can approach this average.

Suppose we design the code using an approximate distribution $q$, with ideal code lengths $-\log q(x)$, but the outcomes still follow the true distribution $p$. The average length is the **cross-entropy**:

$$
H(p, q) = -\sum_x p(x)\log q(x) = \mathbb{E}_{x\sim p}[-\log q(x)]
$$

The mismatched code has $H(p,q)\geq H(p)$. The gap is **KL divergence**:

$$
D_{KL}(p \,\|\, q) = H(p, q) - H(p) = \sum_x p(x)\log\frac{p(x)}{q(x)} = \mathbb{E}_{x\sim p}\!\left[\log\frac{p(x)}{q(x)}\right]
$$

KL measures the extra coding cost of using $q$ in place of $p$. It is nonnegative and is zero exactly when $p=q$.

The order matters. **The expectation in a KL divergence is over its first argument.** Swapping $p$ and $q$ changes what gets sampled and which log-ratio is averaged:

$$
D_{KL}(p \,\|\, q) = \mathbb{E}_{x\sim p}\!\left[\log\frac{p(x)}{q(x)}\right] \quad\text{vs}\quad D_{KL}(q \,\|\, p) = \mathbb{E}_{x\sim q}\!\left[\log\frac{q(x)}{p(x)}\right]
$$

If $p$ is the target and $q$ the approximation, the first quantity is called **forward KL** and the second **reverse KL**. Their different behavior follows directly from this asymmetry.

Forward KL diverges to $+\infty$ wherever $p(x)>0$ and $q(x)\to0$. The approximation must keep probability mass wherever the target has support. Under a restricted model family this favors **mass-covering**, often a broad approximation. Reverse KL averages only where $q$ has support. It can ignore some modes of $p$ and focus on one high-density region. This tendency is called **mode-seeking**.

> Choosing the KL direction in distillation determines which distribution supplies training samples and how the student prioritizes the teacher's modes.

## 2. The KL directions of SFT and OPD

In supervised fine-tuning (SFT), the teacher $\pi_T$ provides trajectories $y$ that form the dataset. The student $\pi_s$ maximizes their log-likelihood. Equivalently, it minimizes

$$
\mathcal{L}_{\text{SFT}} = -\mathbb{E}_{y\sim\pi_T}[\log\pi_s(y|x)]
$$

This is $H(\pi_T,\pi_s)$. Apply $H(p,q)=H(p)+D_{KL}(p\|q)$ and observe that the fixed teacher's entropy $H(\pi_T)$ does not depend on the student parameters:

$$
\mathcal{L}_{\text{SFT}} = H(\pi_T) + D_{KL}(\pi_T\,\|\,\pi_s) \;\;\Longleftrightarrow\;\; \min_\theta D_{KL}(\pi_T\,\|\,\pi_s)
$$

**SFT minimizes forward KL** with the expectation taken over teacher-generated data. It pressures the student to cover the teacher's trajectory modes, including modes the student may struggle to learn. Training follows the teacher's trajectories, whereas inference follows the student's own trajectories. That difference is the source of the train–inference mismatch discussed here.

OPD reverses the direction and minimizes

$$
\mathcal{L}_{\text{OPD}} = D_{KL}(\pi_s\,\|\,\pi_T) = \mathbb{E}_{y\sim\pi_s}\!\big[\log\pi_s(y|x) - \log\pi_T(y|x)\big]
$$

The expectation is now over the student, so **the student generates the rollouts**. On-policy sampling follows from the reverse-KL objective. The mode-seeking tendency is useful for a much smaller student. It can focus on paths it can reach and use the teacher to improve those paths. SFT and OPD both align distributions, with different sampling distributions and different consequences for mode coverage and train–inference mismatch.

## 3. From reverse KL to a per-token dense reward

The goal is to turn $\min D_{KL}(\pi_s\|\pi_T)$ into a policy gradient where the teacher scores each token. The following six steps are algebraic identities for this objective.

### Step 1. Negate and split the objective

Multiply by $-1$ to replace minimization with maximization:

$$
\min_\theta D_{KL}(\pi_s\,\|\,\pi_T) \;\Longleftrightarrow\; \max_\theta\; J(\theta), \quad J(\theta) = \mathbb{E}_{y\sim\pi_s}\!\big[\log\pi_T(y|x) - \log\pi_s(y|x)\big]
$$

Separate the two terms:

$$
J(\theta) = \underbrace{\mathbb{E}_{y\sim\pi_s}[\log\pi_T(y|x)]}_{(A)\;\text{reward term}} + \underbrace{\mathbb{E}_{y\sim\pi_s}[-\log\pi_s(y|x)]}_{(B)\;=\,H(\pi_s)\;\text{entropy regularizer}}
$$

Term (B) is exactly Shannon entropy. The objective becomes

$$
\boxed{\;\max_\theta\;\; \mathbb{E}_{y\sim\pi_s}[R(y)] + H(\pi_s), \quad R(y) := \log\pi_T(y|x)\;}
$$

This has the standard **entropy-regularized RL** form, familiar from soft actor-critic. The teacher log-likelihood supplies a reward for the trajectory. Student entropy encourages the policy to retain some diversity.

#### Why call the teacher log-probability a reward?

**First, it has exactly the form of the standard RL term.** In RL, $J_{\text{RL}}(\theta)=\mathbb E_{y\sim\pi_\theta}[R(y)]$ samples trajectories from the current policy and scores them with a scalar reward.

$$
\underbrace{\mathbb{E}_{y \sim \pi_\theta}[R(y)]}_{\text{standard RL}} \quad\text{vs}\quad \underbrace{\mathbb{E}_{y \sim \pi_s}[\log \pi_T(y|x)]}_{\text{OPD term (A)}}
$$

With $R(y):=\log\pi_T(y|x)$, the OPD term is literally the expected reward. The student samples trajectories and the teacher supplies the score.

**Second, the interpretation of the score fits.** A trajectory the teacher considers likely gets a higher $\log\pi_T(y|x)$. A trajectory it considers extremely unlikely gets a lower one. The teacher can score samples using its ordinary logits. A separate reward model is unnecessary for this objective.

In information-theoretic terms, $I(y)=-\log p(y)$, so $\log\pi_T(y|x)=-I_T(y)$. A higher reward means the teacher needs a shorter ideal code for the student's sample. The reward is the negative coding cost under the teacher's distribution.

**Third, a distribution can define a reward through its log-probability.** From the RL-as-inference perspective, write $p(y)\propto\exp(R(y))$, or $R(y)=\log p(y)+\text{const}$. Treat the teacher as the expert distribution and its log-probability gives the corresponding reward. In entropy-regularized RL, the optimum $\pi^*(y)\propto\exp(R(y))$ connects the two quantities in the other direction. OPD and soft RL meet at this objective.

**A token-level example.** Suppose the student produces the token “therefore” at some position.

- The teacher assigns it $\pi_T=0.6$, so $\log\pi_T=-0.51$.
- The student assigns it $\pi_s=0.1$, so $\log\pi_s=-2.30$.
- The dense reward at this position is $r_t=-0.51-(-2.30)=+1.79\gt0$.

The signal encourages the student to produce “therefore” in that context. If it produces “however” instead, and the teacher assigns $\pi_T=0.02$ while the student assigns $\pi_s=0.3$, then $r_t=-3.91+1.20=-2.71\lt0$. That token gets discouraged. The teacher's log-probability is the reward component, and its difference from the student's log-probability determines the dense signal.

#### Why does the student term behave like entropy regularization and a KL constraint?

**Entropy keeps the student from collapsing.** Taking the expectation of term (B) gives

$$
\mathbb{E}_{y\sim\pi_s}[-\log\pi_s(y|x)] = H(\pi_s)
$$

It enters the maximization with a positive sign:

$$
\max_\theta\ \mathbb{E}_{y\sim\pi_s}[\log\pi_T(y|x)] + H(\pi_s)
$$

If we maximized only the reward, the optimum could concentrate all probability on $\arg\max_y\log\pi_T(y|x)$. That deterministic policy has zero entropy. A positive entropy term makes collapse costly. This matters in creative tasks or when sampling several candidate answers.

**The sum of both terms gives a KL constraint.** Expand reverse KL:

$$
D_{KL}(\pi_s \parallel \pi_T) = \underbrace{\mathbb{E}_{y\sim\pi_s}[\log\pi_s]}_{=\,-H(\pi_s)} - \underbrace{\mathbb{E}_{y\sim\pi_s}[\log\pi_T]}_{\text{reward}}
$$

Rearrange:

$$
H(\pi_s) = \underbrace{\mathbb{E}_{y\sim\pi_s}[\log\pi_T]}_{\text{reward term}} - D_{KL}(\pi_s \parallel \pi_T)
$$

The reward and entropy terms together equal negative reverse KL. In the entropy-regularized view, the optimal policy is

$$
\pi_s^*(y|x) \propto \exp(R(y)) = \pi_T(y|x)
$$

after setting $R=\log\pi_T$. With full capacity, this brings a freely optimized student distribution to the teacher distribution.

**A comparison with PPO.** In PPO or RLHF, you may encounter a loss of the form

$$
\mathcal{L}_{\text{PPO}} = -\mathbb{E}[R(y)] + \beta \cdot D_{KL}(\pi_\theta \parallel \pi_{\text{ref}})
$$

The KL penalty limits departures from a reference model. The roles in OPD look like this:

| Role | Counterpart in OPD |
| --- | --- |
| Current policy $\pi_\theta$ | The student $\pi_s$ being optimized |
| Reference policy $\pi_{\text{ref}}$ | The fixed teacher $\pi_T$ |
| Reward $R$ | The teacher log-probability $\log\pi_T$ |
| KL penalty | Comes from combining the student and teacher terms |

An explicit PPO KL penalty can have a tunable coefficient $\beta$. In the OPD identity above, the coefficient on the student entropy term is one. The term on its own is entropy regularization, and its combination with the teacher term gives the reverse-KL objective.

**What if we remove term (B)?**

$$
\max_\theta\ \mathbb{E}_{y\sim\pi_s}[\log\pi_T(y|x)] \quad (\text{no entropy regularization})
$$

The student would put its mass at a highest-reward $y^*$ and could collapse to $\delta_{y^*}$. Keeping the entropy term rewards the student for preserving some probability elsewhere. The unconstrained optimum for the complete objective is $\pi_s=\pi_T$.

### Step 2. Differentiate the sampling distribution as well

We want $\nabla_\theta J(\theta)$. The sampling distribution $\pi_s$ itself depends on $\theta$, so start by writing the expectation as a sum. Suppress $x$ for readability:

$$
J(\theta) = \sum_y \pi_s(y;\theta)\cdot\big[\log\pi_T(y) - \log\pi_s(y;\theta)\big]
$$

The product rule gives one term for the student probability outside the brackets and another for the log-probability inside:

$$
\nabla_\theta J = \underbrace{\sum_y \nabla_\theta\pi_s(y)\cdot[\log\pi_T(y) - \log\pi_s(y)]}_{\text{first term}} + \underbrace{\sum_y \pi_s(y)\cdot\nabla_\theta[\log\pi_T(y) - \log\pi_s(y)]}_{\text{second term}}
$$

### Step 3. Apply the score-function identity to the first term

Use $\nabla_\theta\pi_s=\pi_s\nabla_\theta\log\pi_s$. This follows from differentiating $\log f$ and is the **score-function trick** used in RL.

$$
\text{first term} = \sum_y \pi_s(y)\cdot\nabla_\theta\log\pi_s(y)\cdot[\log\pi_T(y) - \log\pi_s(y)] = \mathbb{E}_{y\sim\pi_s}\!\big[\nabla\log\pi_s(y)\cdot A(y)\big]
$$

Define the advantage

$$
A(y) := \log\pi_T(y|x) - \log\pi_s(y|x)
$$

The first term now has the usual policy-gradient form.

### Step 4. The second derivative term is zero in expectation

The teacher is fixed. The remaining derivative inside the brackets is $-\nabla_\theta\log\pi_s(y)$:

$$
\text{second term} = -\sum_y \pi_s(y)\cdot\nabla_\theta\log\pi_s(y) = -\mathbb{E}_{y\sim\pi_s}[\nabla_\theta\log\pi_s(y)]
$$

Its expectation is zero because $\pi_s$ is normalized:

$$
\mathbb{E}_{y\sim\pi_s}[\nabla_\theta\log\pi_s(y)] = \sum_y \pi_s(y)\cdot\frac{\nabla_\theta\pi_s(y)}{\pi_s(y)} = \sum_y \nabla_\theta\pi_s(y) = \nabla_\theta\underbrace{\sum_y \pi_s(y)}_{=\,1} = \nabla_\theta(1) = 0
$$

This cancels the explicit derivative of the student log-probability inside the brackets. The entropy contribution remains in the score-function term. The same normalization identity explains why a constant baseline does not change the expected REINFORCE gradient.

### Step 5. Combine the terms into a policy gradient

Only the first term remains:

$$
\boxed{\;\nabla_\theta J = \mathbb{E}_{y\sim\pi_s}\!\Big[\nabla_\theta\log\pi_s(y|x)\cdot\underbrace{\big(\log\pi_T(y|x) - \log\pi_s(y|x)\big)}_{\text{advantage}\;A(y)}\Big]\;}
$$

Compare this with $\nabla J=\mathbb E_{y\sim\pi_\theta}[\nabla\log\pi_\theta(y)R(y)]$. The form is the same. The weight here is the difference between the log-probabilities the teacher and student assign to the trajectory.

### Step 6. Factorize autoregressively to obtain token-level rewards

An autoregressive LLM factorizes the log-likelihood of a trajectory:

$$
\log\pi(y|x) = \sum_{t=1}^{T}\log\pi(y_t\mid x, y_{\lt t})
$$

Substitute this factorization into the advantage:

$$
A(y) = \sum_{t=1}^{T}\underbrace{\big[\log\pi_T(y_t|x,y_{\lt t}) - \log\pi_s(y_t|x,y_{\lt t})\big]}_{r_t\;:\;\text{dense reward at token }t}
$$

At each position, the teacher scores the token in the context that the student actually reached. Positive $r_t$ means the teacher gave that token more probability than the student, providing a reinforcing signal. Negative $r_t$ discourages it. The trajectory's advantage is the sum of these dense per-token rewards.

That completes the connection from reverse KL to teacher-scored RL. The six steps use algebraic identities.

## 4. Comparing SFT, OPD, and GRPO

| Dimension | SFT | OPD | GRPO / RLVR |
|---|---|---|---|
| Objective | Cross-entropy $H(\pi_T,\pi_s)$ | Reverse KL $D_{KL}(\pi_s\,\|\,\pi_T)$ | Expected reward, with KL as a possible constraint |
| KL direction | Forward KL | Reverse KL | The reward objective has no direct KL equivalent |
| Sampling distribution | $\pi_T$ (off-policy) | $\pi_s$ (on-policy) | $\pi_s$ (on-policy) |
| Signal granularity | Dense, per-token cross-entropy | Dense, per-token log-ratio | Often sparse, one value per trajectory |
| Geometric tendency | Mass-covering | Mode-seeking | Depends on the reward |
| Train–inference mismatch from teacher rollouts | Present | Avoided by student rollouts | Avoided by student rollouts |
| Credit assignment | Supervised token labels | Token-level signal | Often needs group normalization, GAE, or another estimator |
| Signal source | Ground-truth labels | One teacher forward pass | Environment, verifier, or reward model |
| Engineering cost | One student forward pass | One student rollout and one teacher forward pass | Multiple rollouts plus reward evaluation |

OPD combines training on student trajectories with dense feedback. In the native token-level formulation, teacher and student need compatible tokenizers and vocabularies so the teacher can score the student trajectory.

## 5. Practical implementation notes

**A direct token-level loss is possible.** An implementation can evaluate reverse KL between the two vocabulary distributions at each position and differentiate it on the sampled prefixes:

$$
\mathcal{L}_{\text{OPD,impl}} = \sum_{t=1}^{T} D_{KL}\!\big(\pi_s(\cdot|x,y_{\lt t}) \,\|\, \pi_T(\cdot|x,y_{\lt t})\big)
$$

This uses a dense, differentiable signal and avoids a score-function estimate at each fixed prefix. The six-step derivation above characterizes the full trajectory objective. The practical loss computes the token-level terms on the collected rollouts. Several distillation losses in verl take this direct approach.

**The teacher can score a whole rollout in one pass.** After the student generates $y$, process $(x,y)$ with teacher forcing and obtain the logits for every position at once. This computes the full set $\{r_t\}$. A GRPO group typically uses multiple rollouts, for example four to sixteen, in addition to reward evaluation.

**An existing GRPO pipeline can be reused.** OPD can replace group-relative advantages with signals from teacher and student logits while retaining much of the rollout and loss pipeline. Thinking Machines' *On-Policy Distillation* and MiniLLM (Gu et al., ICLR 2024) belong to this broader family of methods.

**The teacher has to score the student's tokens for this formulation.** Using different tokenizers, as in GPT-4 to Qwen, prevents a direct comparison of token probabilities. Other options include SFT on teacher samples or black-box reward distillation.

## 6. Takeaway

> **OPD combines reverse KL and its on-policy sampling with the teacher's token-level scores and the student's entropy.**

Forward KL yields the teacher-sampled SFT objective. Reverse KL gives the student-sampled OPD objective. Negating and splitting it, applying the score-function identity, and using normalization gives the entropy-regularized policy gradient. Autoregressive factorization then exposes the per-token reward.

OPD sits between SFT and RL in practice. It retains dense supervision and trains on the trajectories the student reaches. This combination can be particularly attractive when the student is much smaller than the teacher.

---

> For the five Thinking Machines experiments, THUNLP's analysis of success and failure cases, and a tour of the tinker-cookbook code, see [On-Policy Distillation: Understanding SFT, RL, and OPD through Distributions]({{< relref "/posts/on-policy-distillation" >}}).
