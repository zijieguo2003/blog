---
title: "On-Policy Distillation: Understanding SFT, RL, and OPD through Distributions"
date: 2026-05-25T10:00:00+08:00
lastmod: 2026-05-25T10:00:00+08:00
author: "ZijieGuo"
description: "A distributional comparison of SFT, RL, and OPD, including reverse KL, the reported experiments, when OPD works, and a walk through tinker-cookbook."
keywords: ["On-Policy Distillation", "OPD", "Distillation", "Reinforcement Learning", "Post-training", "LLM", "Reverse KL"]
tags: ["LLM", "Reinforcement Learning", "Distillation", "Post-training", "OPD"]
categories: ["Technology"]
draft: false
math: true
showToc: true
TocOpen: false
ShowReadingTime: true
ShowCodeCopyButtons: true
ShowShareButtons: true
---

> These notes review on-policy distillation (OPD), from the distributional view to the Thinking Machines experiments, THUNLP's analysis of failure cases, and the implementation in tinker-cookbook.
>
> For the mathematical derivation from information theory through reverse KL to a dense reward at each token, see [From Information Theory to On-Policy Distillation: A Full Derivation]({{< relref "/posts/opd-derivation" >}}).

## 0. References and source code

- Thinking Machines, [On-Policy Distillation](https://thinkingmachines.ai/blog/on-policy-distillation/).
- nrehiew_, [SFT, RL, and On-Policy Distillation Through a Distributional Lens](https://nrehiew.github.io/blog/sft_rl_opd/) and the [accompanying post](https://x.com/nrehiew_/status/2053482349300797526).
- Thinking Machines, [distillation recipes in tinker-cookbook](https://github.com/thinking-machines-lab/tinker-cookbook/tree/main/tinker_cookbook/recipes/distillation).
- THUNLP, [Rethinking On-Policy Distillation of Large Language Models](https://arxiv.org/abs/2604.13016).

## 1. Post-training changes the model's distribution

A language model goes through pretraining, sometimes mid-training on domain knowledge, and then post-training. Given a prompt $x$, it describes a **conditional probability distribution** over possible responses $y$:

$$
\pi_\theta(y \mid x)=\prod_{t=1}^{T}\pi_\theta(y_t \mid x,y_{\lt t})
$$

SFT, RL, and OPD all modify this distribution. A useful first distinction is where the training trajectories come from.

![Off-policy and on-policy training compared](Pasted-image-20260513090303.png)

- **Off-policy training** learns from externally supplied outputs, as in ordinary SFT.
- **On-policy training** samples trajectories from the student and attaches a learning signal to them. This lets it learn directly from states it visits. With an outcome-only reward, however, it can learn that a trajectory failed without knowing whether the order of operations or the arithmetic itself caused the error.

| Method | Where trajectories come from | On-policy | Signal density | Information intuition |
| --- | --- | --- | --- | --- |
| **SFT / off-policy distillation** | Human annotations or teacher outputs | No | Dense | $O(N)$ bits, with a potential distribution mismatch |
| **RL with outcome rewards** | Current policy rollouts | Yes | Sparse | $O(1)$ bits per episode |
| **On-policy distillation** | Student rollouts | Yes | Dense | $O(N)$ bits along student trajectories |

> **OPD combines the relevance of on-policy rollouts with dense teacher feedback.**

## 2. How the three paradigms differ

Whether an update causes catastrophic forgetting or generalizes well depends in part on whether the model learns on states it already visits.

### 2.1 SFT and off-policy distillation fit external data

The cross-entropy objective can be written as

$$
H(p,q)=H(p)+D_{KL}(p\parallel q)
$$

Because the target data distribution $p$ is fixed, minimizing cross-entropy is equivalent to minimizing forward KL, $D_{KL}(p\parallel q)$. The model is pulled toward the external data distribution. A large gap between the training data and the original distribution can produce broad changes.

**How a general model can forget during domain adaptation.** Domain-specific tokens, such as terminology and code, may lie outside the model's original high-probability region. Cross-entropy increases their probability. A large shift can disturb the distribution supporting general knowledge and degrade general tasks. Mixing general-purpose data into training is a common way to limit the shift.

**SFT applies the same token-level loss to different kinds of tokens.** Ordinary SFT has no built-in mechanism to distinguish a mathematical conclusion or code semantics from connective words or formatting. In an autoregressive model, a mistake can also send the student to a prefix that the teacher never visited. Errors then compound, as discussed by Ross et al. in DAgger. This helps explain the limits of off-policy imitation.

SFT remains useful for cold starts, output formats, stylistic constraints, and initialization before RL.

### 2.2 RL reshapes the current policy locally

RL samples from the model's current policy and scores its outcomes:

$$
J(\theta)=\mathbb{E}_{y\sim \pi_\theta(\cdot\mid x)}[r(x,y)]
\qquad
\nabla J(\theta)=\mathbb{E}_{y\sim \pi_\theta}[A(x,y)\nabla \log \pi_\theta(y\mid x)]
$$

The model generates the response, so the sampled tokens lie in regions it can already reach. The reward tells the policy which trajectories to favor. The direct update concentrates on regions near the current policy, including better nearby solutions. That can limit the broad distribution shifts seen when fitting unfamiliar external data.

### 2.3 OPD applies dense teacher feedback to student rollouts

Like distillation, OPD uses dense supervision from a teacher. Like on-policy RL, it trains on the student's own trajectories.

| Objective | Samples come from | KL direction |
| --- | --- | --- |
| SFT | Teacher rollouts $\pi_T$ | Forward KL: $D_{\mathrm{KL}}(\pi_T \parallel \pi_s)$ |
| OPD | Student rollouts $\pi_s$ | Reverse KL: $D_{\mathrm{KL}}(\pi_s \parallel \pi_T)$ |

The objective minimizes reverse KL from student to teacher:

$$
D_{KL}(\pi_s \parallel \pi_T) = \mathbb{E}_{y\sim \pi_s}\left[\log \pi_s(y\mid x)-\log \pi_T(y\mid x)\right]
$$

Equivalently, maximize

$$
\mathbb{E}_{y\sim \pi_s}\left[\log \pi_T(y\mid x)-\log \pi_s(y\mid x)\right]
$$

The teacher log-probability $\log\pi_T(y\mid x)$ provides dense reward, and $-\log\pi_s(y\mid x)$ contributes entropy regularization. The two together give the reverse-KL objective. See the [six-step derivation]({{< relref "/posts/opd-derivation" >}}) for why this yields a policy gradient with a teacher score at each token.

![How OPD uses the structure of an RL training loop](Pasted-image-20260525112415.png)

### 2.4 A short analogy

- **SFT:** Someone hands me the answer and I imitate it. The update can move the whole distribution toward the examples.
- **RL:** I solve the problem and a reward tells me how well I did. I adjust near my current strategy.
- **OPD:** I solve the problem and a teacher comments on each step I actually took. I practice on my own trajectories with detailed feedback.

![Chess analysis interface illustrating feedback for individual moves](Pasted-image-20260525112331.png)

The teacher in OPD scores the student's trajectory, including states the student reached on its own. That is the practical distinction from ordinary off-policy SFT.

## 3. How OPD works

### 3.1 Reverse KL and dense reward

Reverse KL has three useful properties in this setting.

- **Mode-seeking.** A capacity-limited student can focus on good strategies from the teacher instead of spending capacity on every mode.
- **Reduced exposure bias.** Sampling from the student makes training see prefixes it will also encounter in inference.
- **A directly defined target.** Zero KL means matching the teacher distribution. This form of supervision avoids relying solely on an outcome reward that can be gamed.

![The token-level reverse-KL expression evaluated on student samples](Pasted-image-20260513102209.png)

### 3.2 Penalizing the forking token

The teacher evaluates tokens under prefixes the student actually generated. The strength of the signal can vary through a trajectory.

- **At a forking token:** The student veers off course. The teacher distribution can differ sharply, leading to a large KL signal.
- **After the fork:** Given the mistaken prefix, subsequent steps can be self-consistent. Local KL may fall near zero.
- **At the final wrong answer:** That answer can be reasonable given the wrong prefix and therefore receive little local penalty.

This can concentrate the gradient where the trajectory first went wrong.

### 3.3 Why OPD can resist forgetting

SFT on an external dataset can move the overall probability distribution and disturb unrelated capabilities. OPD scores trajectories the student can already reach, so the update stays closer to the distribution used in inference.

**On-policy data can act as implicit regularization.** nrehiew frames it as selecting task-solving strategies close to the current model. Some RL runs retain resistance to forgetting even after an explicit KL penalty is removed. This is evidence that the rollout distribution itself contributes to the effect.

### 3.4 Continual learning

Even SFT on self-generated data can cause drift. A finite batch represents the current distribution imperfectly. After the model has changed, the fixed samples become increasingly off-policy.

In OPD the teacher stays fixed while the student keeps generating new examples to score. This gives a stable behavioral target when learning new information and recovering earlier skills. See `5.4.

## 4. Experiments and observations

The following results are from the Thinking Machines discussion. Each setup tests a particular question.

### 4.1 Mathematical reasoning on AIME ’24

**Setup.** SFT on 400K OpenThoughts-3 prompts takes Qwen3-8B-Base to about 60%. Compare three post-training paths from there.

![SFT results and extrapolation on AIME ’24 for Qwen3-8B-Base](Pasted-image-20260525112447.png)

| Method | AIME ’24 | Relative compute |
|---|---|---|
| Extend SFT to 2M prompts (extrapolated) | ~70% | 1× |
| Qwen3 RL (17,920 GPU hours) | 67.6% | ≈1× |
| **On-policy distillation** | **70%** | **9–30× less compute** |

- OPD reaches 70% in 150 steps, about 77K prompts. The RL comparison reaches about 68% at its reported budget.
- The reported saving is about 9× if the dataset is available and about 30× if it must be generated.
- LoRA trails full fine-tuning by 13 points at the SFT stage and by 6 points after OPD.

### 4.2 Efficiency of self-distillation

**Setup.** Start with Qwen3-8B-Base. Run RL to produce a teacher, then distill its policy back into the base model with OPD.

![Steps needed for self-distillation and RL](Pasted-image-20260525114540.png)

OPD approaches zero training KL and recovers the teacher's AIME performance within 10 steps. RL takes about 70 steps to reach the same level. The reported overall compute saving is 50–100×. Shorter contexts can be used for training without waiting for every complete rollout, and a strong SFT initialization allows small batches.

### 4.3 What happens if we train on a single question?

**Setup.** Use one question for 20 steps, with 256 rollouts per step.

![Single-question OPD and the relationship between KL and AIME accuracy](Pasted-image-20260525114558.png)

In this experiment, repeated distillation on one question can recover the teacher's AIME ’24 performance. The suggested explanation is that reverse KL conveys more of the distribution than a single correct answer. Under the same setup, RL can overfit to the answer. The plot also shows that the lowest training KL and the highest accuracy occur at different times. Near-zero training KL can be an overfitting signal here.

### 4.4 Personalizing an internal assistant while retaining skills

**Setup.** Mid-train Qwen3-8B on internal documents and track knowledge QA and instruction following on IFEval.

![IFEval degradation after mid-training](Pasted-image-20260525114426.png)

![IFEval recovery under different mid-training mixtures](Pasted-image-20260525114444.png)

| Stage | Internal QA | IFEval |
|---|---|---|
| Original Qwen3-8B | 18% | 85% |
| + Mid-train on 100% documents | 43% | 45% |
| + Mid-train on 70% documents | 36% | 79% |
| **+ Mid-train at 70%, then distill** | **41%** | **83%** |

The tested mid-training mixtures degrade instruction following, including with LoRA. Using an earlier checkpoint as the OPD teacher recovers most of the lost instruction-following ability. The experiment also suggests positive transfer between acquired knowledge and conversational capability.

![LoRA and full fine-tuning across mid-training mixtures on IFEval](Pasted-image-20260525114506.png)

### 4.5 Teacher quality and student performance

In the minimal code-editing setup, an SFT teacher loses more of its original capability and generalizes less well than an RL teacher. Distilling each teacher with OPD yields two students whose final performance is close. Both clearly beat the SFT teacher.

This points to the importance of training on the student's distribution. The quality of the teacher distribution still matters, and the result shows it is only one factor.

### 4.6 Why a student might outperform its teacher

nrehiew suggests two mechanisms for cases where the OPD student matches or exceeds its teacher.

1. **The student visits different failure states.** As in the DAgger argument, teacher and student make different mistakes. OPD queries the teacher at states the student actually reaches, including failures that would be absent from teacher-only trajectories.
2. **Distribution matching exposes more than a top choice.** The teacher distribution includes uncertainty, style, and reasoning preferences. The reverse-KL objective can convey more of this information than greedy imitation of the teacher's preferred answer.

## 5. Seven lessons

### 5.1 Dense rewards convey more information

For an episode with $N$ tokens, the intuition is that an outcome reward supplies $O(1)$ bits, whereas distillation supplies a signal at all $N$ positions. This difference in feedback density helps explain the reported convergence differences. The exact savings depend on the experiment.

### 5.2 RL discovers strategies and distillation transfers them

Much of RL's compute goes into rollout search and credit assignment. Once RL has found a good strategy, distillation can train another model on the resulting behavior without replaying every intermediate policy. A practical staged pipeline is to use RL to explore on a large model, then use OPD to transfer its strategy to a smaller model.

### 5.3 On-policy data are an implicit regularizer

A fixed, finite self-SFT dataset becomes increasingly off-policy as the model updates, even if it was initially sampled from that model. OPD keeps the teacher fixed and refreshes the student rollouts. The updated model therefore receives supervision on states it actually visits. This gives a mechanism for the anti-forgetting effect discussed in `3.3.

### 5.4 Alternating knowledge acquisition and behavioral recovery

**Mid-train to acquire new knowledge → distill on-policy to restore earlier behavior → repeat.**

This pattern can help an agent system keep up with new information while retaining desired behavior.

### 5.5 Diversity helps more than repeating one prompt

In the comparison described here, 64 prompts per batch generalize better than repeatedly using one prompt. The repeated single prompt can lower training KL faster. Evaluate generalization alongside training KL.

### 5.6 The ceiling depends on the teacher's capabilities

The two THUNLP conditions in `6 boil down to a student that can follow the teacher's approach and a teacher that has something new to offer. A teacher with a genuinely new capability can be hard to align with, while a nearly identical teacher may provide little new knowledge. As students improve, it gets harder to find both conditions together.

Cold-start SFT can widen the useful region by improving overlap. In the pipeline discussed here, RL is the proposed way to discover new capabilities repeatedly. OPD transfers what RL has found to a smaller model. After the student catches up, the cycle can start again.

### 5.7 A three-way trade-off

nrehiew frames ideal post-training as combining three properties:

- **On-policy data** match the states visited by the student and can help resist forgetting.
- **Dense credit assignment** gives feedback at the token level.
- **Unbiased feedback** would directly reflect the true reward.

| Method | On-policy | Dense | Unbiased in the stylized comparison |
| --- | --- | --- | --- |
| **SFT** | ✗ | ✓ | ✓ with trusted human labels |
| **RL with outcome rewards** | ✓ | ✗ | ✓ with a valid outcome reward |
| **OPD** | ✓ | ✓ | ✗, since the teacher can be biased |

In this framework, OPD trades unbiasedness for on-policy data and dense feedback. The teacher's quality therefore limits what can be transferred.

## 6. When OPD succeeds or fails

THUNLP analyzes the mechanisms in [Rethinking On-Policy Distillation of Large Language Models](https://arxiv.org/abs/2604.13016). The authors emphasize two conditions.

### 6.1 Thinking-pattern consistency

Teacher–student compatibility matters as much as absolute teacher performance in the reported setups.

- A weaker teacher with compatible reasoning can beat a stronger teacher with mismatched reasoning.
- **Overlap Ratio** measures the fraction of tokens shared by the teacher's and student's top-$k$ sets.
- A GRPO-trained teacher can start with higher overlap and yield better OPD despite lower standalone performance.
- Distilling a post-RL model toward its pre-RL checkpoint causes degradation in the reverse comparison, consistent with transferring reasoning patterns.

### 6.2 Knowledge novelty

Teachers trained by scaling the same training pipeline may offer limited gains. Genuinely new capabilities obtained through RL can be easier to benefit from than additional SFT compute alone, provided the teacher and student are compatible.

### 6.3 Implementation variants

| Variant | What it computes | Trade-off |
|---|---|---|
| **Sampled-token OPD** | Monte Carlo estimate from a sampled token | Cheapest. Comparable to top-$k$ with $k\geq4$ in the reported experiments |
| **Full-vocabulary OPD** | Full vocabulary KL at each position | Most complete, most expensive |
| **Top-$k$ OPD** | KL restricted to the top $k$ tokens | Balances cost and coverage |
| **OPSD, on-policy self-distillation** | The same model acts as teacher with a privileged prefix | An option when no stronger external teacher is available |

Top-1 can suffer from mode-concentration instability. In the paper's setup, $k\geq4$ retains enough information.

### 6.4 Training diagnostics

| Metric | Meaning | Successful training | Failure |
|---|---|---|---|
| **Overlap Ratio** | Fraction of tokens shared by teacher and student top-$k$ sets | Rises steadily from ~72% to >91% | Stalls |
| **Overlap-Token Advantage** | Difference after renormalizing over the shared tokens | Moves toward zero | Persists |
| **Entropy Gap** | Confidence gap at the same state | Shrinks | Persists |

### 6.5 Progressive alignment on high-probability tokens

The shared high-probability tokens carry nearly all of the useful gradient in these experiments.

- About 97–99% of probability mass lies in the overlap.
- Training with loss on just the overlap produces results close to the full top-$k$ loss.
- Reverse KL favors teacher-preferred modes. Shared tokens gain mass, and low-weight non-overlap tokens gradually disappear.

This helps explain why OPD can transfer the important parts of a strategy efficiently.

### 6.6 Interventions when training stalls

**Off-policy cold start.** First do SFT on teacher rollouts, then switch to OPD. This can raise initial overlap.

**Teacher-aligned prompt selection.** Prefer prompts from the teacher's post-training data to improve overlap on high-probability tokens. Using only these prompts can suppress entropy and exploration. Mixing in out-of-distribution prompts is one way to retain diversity.

### 6.7 Limitations

**Trajectory length has a useful range in the reported experiments.** Performance peaks at roughly 3K–7K response tokens and drops beyond about 10K. Late in a long rollout, the teacher may receive unfamiliar student prefixes and produce low-quality scores. Those instabilities can propagate backward through the trajectory.

**Good global reward separation can coexist with poor local gradients.** Failing teachers can show AUROC around 0.73–0.75, similar to successful teachers. Their per-token advantages may nevertheless be uneven across positions, allowing gradients of opposite signs to cancel.

## 7. Where OPD fits in a post-training pipeline

### 7.1 A conventional pipeline

**Pretrain → SFT to bootstrap instruction following → RL to improve capabilities → optional OPD.**

This treats SFT as the usual route to instruction following before RL.

### 7.2 Merging specialists with OPD

The notes discuss systems such as GLM 5 and DeepSeek V4 as examples of putting OPD near the end of training to combine capabilities from several specialist teachers. The idea is to merge behavior at the distribution level using dense supervision.

### 7.3 Choosing by task

| Task | Candidate method | Reason |
| --- | --- | --- |
| Mathematics, code, formal reasoning | **RL** | A verifier can provide a clear outcome reward |
| Creativity, knowledge, style, tool use | **Distillation methods** | Dense distributional information can be more informative than one scalar score |

## 8. A tour of the tinker-cookbook implementation

The [tinker-cookbook source](https://github.com/thinking-machines-lab/tinker-cookbook/tree/main/tinker_cookbook) turns the above objective into a short change to an RL pipeline. The environment returns zero reward. A negative teacher–student KL estimate is added to the advantages so the existing trainer can consume it.

### 8.1 Repository layout

The entry scripts live under `recipes/distillation/`, while the algorithm is under `distillation/`.

| File | Role |
| --- | --- |
| `recipes/distillation/off_policy_reasoning.py` | SFT baseline on OpenThoughts3 teacher data |
| `recipes/distillation/on_policy_distillation.py` | Single-teacher OPD |
| `recipes/distillation/on_policy_multi_teacher.py` | Dataset-specific teachers |
| `recipes/distillation/on_policy_distillation_harbor_multi_turn.py` | Multi-turn tool-use OPD |
| `recipes/distillation/harbor_multiturn.py` | Multi-turn environment with a zero-reward dataset |
| `distillation/train_on_policy.py` | Main OPD loop and KL calculation |
| `distillation/train_off_policy.py` | Off-policy distillation using teacher logits |
| `distillation/datasets.py` | `PromptOnlyEnv` and `CompositeDataset` |
| `distillation/sdft.py` | SDFT variant |

### 8.2 The core function, `incorporate_kl_penalty`

This function in `train_on_policy.py` scores the student's sampled tokens with the teacher and adds the KL-based adjustment to the existing RL advantage.

```python
# 1. Send full student rollouts to the teacher for scoring.
full_sequence_inputs_D = [
    datum.model_input.append_int(
        cast(int, datum.loss_fn_inputs["target_tokens"].data[-1])
    ) for datum in data_D
]
teacher_logprobs_D = await asyncio.gather(*[
    teacher_client.compute_logprobs_async(seq)
    for teacher_client, seq in zip(teacher_clients_D, full_sequence_inputs_D)
])

# 2. Estimate per-token reverse KL = log p_student - log p_teacher.
sampled_logprobs_D = [datum.loss_fn_inputs["logprobs"].to_torch() for datum in data_D]
reverse_kl = [
    (sampled_logprobs - torch.tensor(teacher_logprobs[1:])) * mask
    for teacher_logprobs, sampled_logprobs, mask in safezip(...)
]

# 3. Add the negative KL estimate to the existing RL advantage.
kl_advantages = -kl_penalty_coef * mask * reverse_kl
datum.loss_fn_inputs["advantages"] = (
    datum.loss_fn_inputs["advantages"].to_torch() + kl_advantages
)
```

**Watch the index `teacher_logprobs[1:]`.** The teacher returns log-probabilities aligned to the tokens of the full sequence. The student array contains the log-probabilities of the actually sampled target tokens. The one-position shift puts both arrays on the same prediction positions. That is necessary to apply the penalty to the token where the two policies diverge.

### 8.3 The RL loop with a KL-based reward

| RL step | OPD implementation |
| --- | --- |
| 1. Policy rollout | `do_group_rollout_and_filter_constant_reward()` |
| 2. Reward signal | Add `-KL(π_s ‖ π_T)` with `incorporate_kl_penalty` |
| 3. Advantages | Run `compute_advantages()` and add the KL-based advantage |
| 4. Policy gradient | Use `train_step()` with `importance_sampling` loss |
| 5. Save and evaluate | Reuse the RL pipeline |

Importance sampling, advantage normalization, asynchronous sampling, checkpoints, and evaluation remain part of the same infrastructure. OPD supplies dense teacher feedback to the on-policy rollout machinery.

### 8.4 Five implementation details

#### 1. The environment returns zero reward

`PromptOnlyEnv.step()` provides prompts and always returns `reward=0.0`:

```python
async def step(self, action, *, extra=None):
    return StepResult(reward=0.0, episode_done=True, ...)
```

The KL adjustment supplies the learning signal in this configuration.

#### 2. Keep groups with constant environment rewards

An ordinary RL pipeline can drop groups whose rollouts all have the same reward, since they offer no group-relative signal. OPD disables that filtering:

```python
do_remove_constant_reward_groups=False
```

Even groups with all-zero environment reward carry rich per-token KL feedback.

#### 3. The teacher is read-only

```python
teacher_client = service_client.create_sampling_client(...)  # A sampling client, not a TrainingClient.
```

The sampling client performs inference. The training client updates the student. Keeping the teacher fixed avoids the moving target of self-SFT.

#### 4. The default KL discount factor is zero

```python
kl_discount_factor: float = 0.0  # README: "we generally do not observe this to improve performance"
```

The local per-token signal already helps. The cookbook reports that its additional temporal discounting generally does not improve performance.

#### 5. Importance sampling can account for an older sampler

The default is `loss_fn = "importance_sampling"`. The sampler and trainer run asynchronously, so a rollout can come from a slightly older policy. The importance ratio corrects for that discrepancy.

### 8.5 Multiple teachers

`on_policy_multi_teacher.py` can assign a different teacher to each dataset:

```python
# DeepMath problems use the Qwen3-32B teacher.
deepmath_cfg = DistillationDatasetConfig(
    dataset_builder=deepmath_builder,
    teacher_config=TeacherConfig(base_model="Qwen/Qwen3-32B"),
    groups_per_batch=256,
)
# Tulu3 conversations use the Qwen3-235B-A22B-Instruct teacher.
tulu3_cfg = DistillationDatasetConfig(
    dataset_builder=tulu3_builder,
    teacher_config=TeacherConfig(base_model="Qwen/Qwen3-235B-A22B-Instruct-2507"),
    groups_per_batch=256,
)
```

`CompositeDataset` combines rollouts from several sources. `dataset_indices_P` routes each example to its teacher. This implements the kind of specialist capability merging discussed in `7.2.

### 8.6 Multiple rounds of tool use

`on_policy_distillation_harbor_multi_turn.py` extends the approach to an agent that calls bash tools across multiple turns in Harbor. System messages, tool replies, and user messages are masked out of the loss. Only tokens generated by the student contribute KL:

```python
HarborDistillationDatasetBuilder(
    ...,
    reward_fn=zero_reward,  # Override HarborReward so the learning signal comes from KL.
)
```

This extends the objective to a multi-turn agent rollout as long as the mask identifies the student's tokens correctly.

### 8.7 The off-policy baseline

`off_policy_reasoning.py` runs ordinary token-level cross-entropy on OpenThoughts3 trajectories generated by a Qwen3-8B teacher. It has no student rollouts, teacher log-probability calls, or KL calculation. The cookbook README reports the following on Qwen3-8B-Base with LoRA rank 128:

| Stage | Steps | AIME ’24 |
|---|---|---|
| SFT / off-policy distillation | **3,000** | ~55% |
| + On-policy distillation | **100 more** | **~65%** |

The additional OPD stage gains roughly 10 points in 100 steps in this recipe. The result illustrates the compute-efficiency argument in the Thinking Machines post.

### 8.8 The implementation in one sentence

Inside an RL loop with zero environment reward, add the teacher–student KL signal to the advantages and keep the rollout, optimization, and evaluation pipeline. This is how the code combines on-policy trajectories with dense distillation feedback.

## 9. Terms used above

**Forking token.** The first token where a trajectory branches away from the teacher-preferred reasoning path.

![An example of a forking token](forking-tokens-en.webp)

**Exposure bias.** During teacher-forced training, the model sees prefixes from training data. At inference it instead sees its own generated prefixes, including mistakes that can compound.

![Exposure bias in autoregressive generation](exposure-bias-en.webp)

## 10. Takeaway

1. **SFT, RL, and OPD start from different data.** SFT fits external trajectories. RL updates from the policy's own rollouts using rewards. OPD uses those same on-policy rollouts and asks the teacher for dense feedback.
2. **Dense feedback helps explain the efficiency gains.** Thinking Machines reports 9–30× savings in one comparison and 50–100× in another. Reverse KL can concentrate feedback around a forking token. The cookbook expresses the key update in about 60 lines and reuses the RL training stack.
3. **Training on student trajectories can limit forgetting.** It focuses updates on prefixes the student visits. One continual-learning pattern is to learn knowledge during mid-training, recover old behavior with OPD, then repeat.
4. **The setup still matters.** THUNLP reports a favorable trajectory length around 3K–7K tokens, with deterioration beyond about 10K. Compatible reasoning patterns and novel teacher knowledge both matter. A cold start or aligned prompts can help when initial overlap is weak.
5. **OPD can combine specialists as a final stage.** It transfers what teachers have learned. In the proposed cycle, RL continues to discover new behavior and OPD carries it into smaller models.

> For the complete algebra from surprisal to a teacher-scored token-level policy gradient, read [From Information Theory to On-Policy Distillation: A Full Derivation]({{< relref "/posts/opd-derivation" >}}).
