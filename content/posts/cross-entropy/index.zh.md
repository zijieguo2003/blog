---
title: "从第一性原理推导交叉熵"
date: 2026-12-06T00:00:00+08:00
description: "从事件的意外程度推导交叉熵、最大似然和 Softmax 梯度，再用 Piccolo 理解为什么损失下降时准确率也可能下降。"
categories: ["技术"]
tags: ["后训练", "信息论", "交叉熵", "数学推导", "Piccolo"]
math: true
companion: piccolo
lastmod: 2026-12-13T00:00:00+08:00
---

分类模型给正确答案 90% 的概率，另一个只给 10%。两者的准确率可能一样，但我们希望训练时把它们区分开。要怎样给概率预测打分？从「越罕见的事，发生时越意外」这条直觉出发，可以一路推到交叉熵、最大似然和 Softmax 的梯度。最后用 Piccolo 的训练记录看一个反直觉的例子：平均损失下降时，答对的题反而可能更少。

{{< figure src="penguin-probability.webp" width="1536" height="1024" alt="两只戴圆眼镜的小企鹅都看到了同一种结果：鱼。左侧事前给它 90% 的概率，右侧只给了 10%。" caption="最后都看到了一条鱼。给鱼 90% 概率的预测，单次对数损失约为 0.105 nat。只给它 10% 的预测，损失约为 2.303 nat。" >}}

本文统一使用自然对数 $\ln$，信息量单位为 nat。$q$ 表示目标概率分布，$p_\theta$ 表示模型预测分布。目标分布可以是真实条件分布、人工硬标签或教师模型提供的软标签，并不必然等于客观真实分布。

---

## 为什么信息量是负对数？

### 从最基本的需求出发

一个事件越不可能发生，当它真正发生时，带来的信息量应该越大。

| 事件 | 发生概率 $p$ | 信息量 $-\ln p$ |
| :--- | ---: | ---: |
| 确定发生 | 1 | 0 |
| 公平硬币出现正面 | 0.5 | 0.693 |
| 小概率事件 | 0.01 | 4.605 |
| 百万分之一的事件 | 0.000001 | 13.816 |

设信息量函数为 $I(p)$，希望它满足：

1. 确定性：$I(1)=0$。
2. 单调性：概率越小，信息量越大。
3. 可加性：独立事件共同发生的信息量等于各自信息量之和。

如果 $A,B$ 相互独立，且发生概率分别为 $p,r$，则

$$
P(A,B)=pr.
$$

因此我们要求

$$
I(pr)=I(p)+I(r).
$$

令 $f(t)=I(e^{-t})$，其中 $t\geq 0$。上式变成

$$
f(t+s)=f(t)+f(s).
$$

在连续性或适当单调性条件下，该函数只能是 $f(t)=ct$，其中 $c>0$ 决定信息量单位。选择自然对数对应的单位，即 $c=1$，得到

$$
\boxed{I(p)=-\ln p.}
$$

**信息量是某个事件发生时的意外程度（surprisal）。** 当模型将正确答案赋予接近零的概率时，对数损失会变得很大。

---

## 熵把意外程度取平均

信息量描述的是单个事件，而熵描述整个概率分布的平均信息量。

设随机变量 $X$ 服从分布 $q$，事件 $X=i$ 发生时的信息量为 $-\ln q_i$。对所有事件求期望：

$$
\begin{aligned}
H(q)
&=\mathbb E_{X\sim q}[-\ln q(X)]\\
&=-\sum_{i=1}^{K}q_i\ln q_i.
\end{aligned}
$$

这就是 Shannon Entropy（香农熵）。约定 $0\ln 0=0$。

以二分类（抛硬币）为例，设正面概率为 $r$：

$$
H(r)=-r\ln r-(1-r)\ln(1-r).
$$

| 正面概率 | 反面概率 | 熵（nat） |
| ---: | ---: | ---: |
| 0% | 100% | 0.000 |
| 10% | 90% | 0.325 |
| 20% | 80% | 0.500 |
| 50% | 50% | 0.693 |
| 80% | 20% | 0.500 |
| 100% | 0% | 0.000 |

对 $r$ 求导：

$$
H'(r)=\ln\frac{1-r}{r},\qquad
H''(r)=-\frac{1}{r}-\frac{1}{1-r}<0.
$$

所以 $r=0.5$ 时熵最大；结果完全确定时熵为零。对于 $K$ 个候选，均匀分布的熵最大，为 $\ln K$。

**熵是分布自身的平均不确定性，而不是另一个模型的预测误差。**

---

## 交叉熵怎样给概率预测打分？

### 3.1 为什么需要两个分布？

假设硬币真实的概率分布是

$$
q=(0.8,0.2),
$$

但模型认为正面和反面的概率相同：

$$
p_\theta=(0.5,0.5).
$$

事件实际按照 $q$ 发生，模型则根据 $p_\theta$ 判断该事件有多意外。因此应该以 $q$ 为权重，计算模型信息量的期望：

$$
\begin{aligned}
H(q,p_\theta)
&=\mathbb E_{X\sim q}[-\ln p_\theta(X)]\\
&=\boxed{-\sum_{i=1}^{K}q_i\ln p_{\theta,i}}.
\end{aligned}
$$

这就是 Cross-Entropy（交叉熵）。

之所以叫「交叉」，是因为它交叉使用了两个分布：

- $q$ 决定事件实际出现的频率。
- $p_\theta$ 决定模型对该事件的预测代价。

### 3.2 为什么准确的概率预测才是最优的？

固定真实分布 $q=(0.8,0.2)$，设模型预测 $p=(s,1-s)$：

$$
L(s)=-0.8\ln s-0.2\ln(1-s).
$$

求导：

$$
L'(s)=-\frac{0.8}{s}+\frac{0.2}{1-s}
=\frac{s-0.8}{s(1-s)}.
$$

令导数为零，得到 $s=0.8$。又因为

$$
L''(s)=\frac{0.8}{s^2}+\frac{0.2}{(1-s)^2}>0,
$$

所以 $s=0.8$ 是唯一最优点。

| 模型预测 $p$ | 交叉熵 | 相对于最优值的额外代价 |
| :--- | ---: | ---: |
| (0.5, 0.5) | 0.693 | 0.193 |
| (0.7, 0.3) | 0.526 | 0.026 |
| **(0.8, 0.2)** | **0.500** | **0.000** |
| (0.9, 0.1) | 0.545 | 0.044 |
| (0.99, 0.01) | 0.929 | 0.429 |

模型过度自信也会受到惩罚。对于真实存在随机性的任务，最优概率分布不是将最大概率推到 100%，而是恢复真实的条件分布（理想模型容量和总体目标下）。

**交叉熵是模型在目标分布下的平均预测意外程度。**

---

## 最大似然怎样推到同一个损失？

从统计学习的角度再推导一次。

给定训练集

$$
\mathcal D=\{(x_i,y_i)\}_{i=1}^{N},
$$

希望寻找一组参数 $\theta$，使模型尽可能解释已观察到的标签。在给定输入后各样本标签条件独立的假设下，条件似然为

$$
P_\theta(Y\mid X)=\prod_{i=1}^{N}p_\theta(y_i\mid x_i).
$$

最大似然估计（MLE）的目标是

$$
\theta^*=\arg\max_\theta\prod_{i=1}^{N}p_\theta(y_i\mid x_i).
$$

因为对数严格单调递增，取对数不会改变最优解：

$$
\theta^*=\arg\max_\theta\sum_{i=1}^{N}\ln p_\theta(y_i\mid x_i).
$$

将最大化转为最小化，再对样本数求平均：

$$
\boxed{
\mathcal L(\theta)=-\frac{1}{N}\sum_{i=1}^{N}\ln p_\theta(y_i\mid x_i).
}
$$

这就是平均负对数似然（NLL）。如果将标签表示为 one-hot 分布 $q_{i,k}=\mathbf 1[y_i=k]$，则

$$
-\ln p_\theta(y_i\mid x_i)
=-\sum_{k=1}^{K}q_{i,k}\ln p_\theta(k\mid x_i).
$$

因此，硬标签分类中的交叉熵就是平均负对数似然。

```text
Maximum Likelihood
    ↓ 取对数：乘法 → 加法
Maximum Log-Likelihood
    ↓ 取负号、平均：最大化 → 最小化
Negative Log-Likelihood = Hard-target Cross-Entropy
```

从总体分布出发，假设 $q(y\mid x)$ 是真实条件分布，则期望 NLL 为

$$
\mathbb E_{x\sim q_X}\left[H(q(\cdot\mid x),p_\theta(\cdot\mid x))\right].
$$

实际训练使用有限样本近似该期望。最小化经验 CE 并不自动保证模型恢复真实分布或泛化良好。

**信息论的平均信息代价，与统计学的最大似然估计，自然导向同一个目标。**

---

## Softmax 梯度为什么是预测减目标？

设模型输出 $K$ 个候选的 logits：$z=(z_1,\ldots,z_K)$。通过 Softmax 得到预测分布：

$$
p_i=\frac{e^{z_i}}{\sum_j e^{z_j}}.
$$

交叉熵为

$$
\mathcal L=-\sum_i q_i\ln p_i.
$$

代入 Softmax，并利用 $\sum_i q_i=1$：

$$
\begin{aligned}
\mathcal L
&=-\sum_i q_i\left(z_i-\ln\sum_j e^{z_j}\right)\\
&=-\sum_i q_i z_i+\ln\sum_j e^{z_j}.
\end{aligned}
$$

对任意 logit $z_k$ 求偏导：

$$
\begin{aligned}
\frac{\partial\mathcal L}{\partial z_k}
&=-q_k+\frac{e^{z_k}}{\sum_j e^{z_j}}\\
&=\boxed{p_k-q_k}.
\end{aligned}
$$

这是 Softmax + CE 最重要的性质之一。

假设正确候选为 A，$q=(1,0,0)$，而模型预测 $p=(0.6,0.3,0.1)$：

| 候选 | 预测 $p$ | 目标 $q$ | 梯度 $p-q$ | Logit 梯度下降方向 |
| :--- | ---: | ---: | ---: | :--- |
| A | 0.6 | 1 | −0.4 | 提高 |
| B | 0.3 | 0 | +0.3 | 降低 |
| C | 0.1 | 0 | +0.1 | 降低 |

当直接优化 logits 时，更新规则为

$$
z_k\leftarrow z_k-\eta(p_k-q_k).
$$

真实神经网络通过链式法则更新共享参数：

$$
\nabla_\theta\mathcal L
=\sum_k(p_k-q_k)\nabla_\theta z_k.
$$

因此，logit 的梯度方向不能简单等同于每个训练样本在共享参数更新后的实际变化；不同样本之间可能发生梯度冲突。

**CE 通过预测分布与目标分布的差值，构造反向传播的直接误差信号。**

---

## KL 散度把拟合误差单独算出来

目标分布自身的不确定性：

$$
H(q)=-\sum_i q_i\ln q_i.
$$

使用模型预测所产生的平均信息代价：

$$
H(q,p)=-\sum_i q_i\ln p_i.
$$

两者相减：

$$
\begin{aligned}
H(q,p)-H(q)
&=\sum_i q_i(\ln q_i-\ln p_i)\\
&=\sum_i q_i\ln\frac{q_i}{p_i}\\
&=D_{\mathrm{KL}}(q\|p).
\end{aligned}
$$

因此

$$
\boxed{H(q,p)=H(q)+D_{\mathrm{KL}}(q\|p).}
$$

{{< figure src="penguin-kl-decomposition-en.webp" width="1536" height="1024" alt="企鹅用两条分段条解释 H(q,p) = H(q) + D_KL(q‖p)。模型给正反面各 50% 概率时，交叉熵 0.693 由蓝色的目标熵 0.500 和橙色的 KL 散度 0.193 组成。模型匹配目标后，蓝段长度不变，橙段归零。" caption="沿用前文的偏硬币。目标的正反面概率为 80% 和 20%，模型起初各给 50%，所以交叉熵约为 0.693 nat。模型也给出 80% 和 20% 后，橙段归零，蓝段仍约为 0.500 nat。这是固定目标时，交叉熵能达到的最低值。条形长度用于示意。" >}}

由 Gibbs 不等式可知 $D_{\mathrm{KL}}(q\|p)\geq0$，且当且仅当 $q=p$ 时为零。简单证明（假设 $p_i>0$ 对所有 $q_i>0$ 成立）：

$$
\begin{aligned}
D_{\mathrm{KL}}(q\|p)
&=-\sum_{i:q_i>0}q_i\ln\frac{p_i}{q_i}\\
&\geq\sum_{i:q_i>0}q_i\left(1-\frac{p_i}{q_i}\right)\\
&=1-\sum_{i:q_i>0}p_i\geq0,
\end{aligned}
$$

其中使用了 $-\ln t\geq1-t$。如果某个 $q_i>0$ 而 $p_i=0$，则 KL 为无穷大。KL 不对称，也不是满足三角不等式的距离。

### Hard Target 与 Soft Target

| | Hard Target | Soft Target |
| :--- | :--- | :--- |
| 目标 $q$ | (1, 0, 0) | (0.7, 0.2, 0.1) |
| 目标熵 | 0 | 0.802 |
| 理论最小 CE | 0 | 0.802 |
| 理论最小 KL | 0 | 0 |
| 关系 | CE = KL | CE − 目标熵 = KL |

具体数值（四舍五入）：

| 目标分布 $q$ | 预测分布 $p$ | CE | $H(q)$ | KL |
| :--- | :--- | ---: | ---: | ---: |
| (1, 0, 0) | (0.7, 0.2, 0.1) | 0.357 | 0.000 | 0.357 |
| (0.7, 0.2, 0.1) | (0.5, 0.3, 0.2) | 0.887 | 0.802 | 0.085 |
| (0.7, 0.2, 0.1) | (0.7, 0.2, 0.1) | 0.802 | 0.802 | 0.000 |

> 硬标签对应的 one-hot 向量也是一个合法的概率分布。即使模型完美复现软标签，CE 也不一定归零；KL 才会归零。有限 logits 的 Softmax 对非目标候选仍赋予正概率，因此 one-hot 目标对应的零 CE 通常是理论下确界。

---

## 交叉熵在后训练中的用法

| 概念 | 数学表达 | 第一性原理含义 |
| :--- | :--- | :--- |
| Information | $-\ln p(x)$ | 单个事件的意外程度 |
| Entropy | $\mathbb E_q[-\ln q]$ | 目标分布自身的平均不确定性 |
| Cross-Entropy | $\mathbb E_q[-\ln p]$ | 模型在目标分布下的平均预测代价 |
| KL Divergence | $\mathbb E_q[\ln(q/p)]$ | 预测偏离目标所产生的额外代价 |

### 延伸到后训练

| 方法 | 与 CE / KL 的联系 |
| :--- | :--- |
| SFT | 硬标签 NLL；语言模型中通常逐目标 token 计算 |
| Knowledge Distillation | 让 Student 分布接近 Teacher 软分布；常用正向 KL 或软标签 CE |
| KL Regularization | 约束当前策略与参考策略的分布差异；方向必须看具体训练目标 |
| Probability Calibration | 交叉熵是严格适当的评分规则；但有限数据、模型失配或分布迁移仍可能导致失校准 |
| Decision Model | 在有限候选集合上直接拟合目标概率分布 |

**最小化交叉熵的本质，是在给定监督信号下，使模型的概率认知尽可能接近目标概率分布。** 如果监督分布本身存在偏差，模型拟合得好不代表其预测就是事实正确的。

---

## Piccolo 怎样用损失诊断训练？

> 原文依据：[Piccolo: Co-Evolving Decision Models and Data through Recursive Self-Improvement](https://arxiv.org/abs/2611.24651)，2026-11-18，arXiv v1。重点参见 §2.1–2.2、§3.2 Structured Feedback、Table 1、§4.2 D2、Appendix B.1 与 D.4。

### 8.1 Decision Model 的候选级交叉熵

Piccolo 不是对任意文本生成序列计算监督损失，而是在此决策接口中，从语言模型原生 LM Head 读取候选标签对应的 logits，再对候选集合重新归一化。设候选数为 $K$、候选标签 token 映射为 $\tau(k)$：

$$
z_{\theta,k}(x)=[W_{\mathrm{LM}}h_\theta(x)]_{\tau(k)},\qquad
p_{\theta,k}(x)=\frac{e^{z_{\theta,k}(x)}}{\sum_{j=1}^{K}e^{z_{\theta,j}(x)}}.
$$

候选级监督目标（论文 Eq. 2）为

$$
\ell_{\mathrm{CE}}(q,p_\theta)=-\sum_{k=1}^{K}q_k\ln p_{\theta,k},
$$

$$
\ell_{\mathrm{CE}}-H(q)=D_{\mathrm{KL}}(q\|p_\theta).
$$

对硬目标 $y$，有

$$
\ell_{\mathrm{CE}}=-\ln p_{\theta,y},\qquad
p_{\theta,y}=e^{-\ell_{\mathrm{CE}}}.
$$

这解释了原文中用硬目标 CE 追踪正确候选概率的含义。例如：

| 单题 CE | 正确候选概率 |
| ---: | ---: |
| 2.303 | 10% |
| 0.693 | 50% |
| 0.223 | 80% |
| 0.105 | 90% |

注意，$e^{-\overline{\ell}}$ 是正确候选概率的几何平均，而不是算术平均。

### 8.2 为什么软目标要扣除目标熵？

假设 Agent 正在比较两个 Semantic Slice。下表是用于说明机制的构造示例，不是 Piccolo 的实验数据。

| 语义切片 | 平均目标熵 | 平均 KL | 平均 CE |
| :--- | ---: | ---: | ---: |
| 数学推理 | 0.10 | **0.40** | 0.50 |
| 开放式决策 | 0.90 | 0.10 | **1.00** |

如果直接按 CE 排序，会认为开放式决策拟合得更差；扣除目标熵后，数学推理的预测偏差实际上更大。

对于一个固定目标的样本或固定样本集合：

$$
\nabla_\theta D_{\mathrm{KL}}(q\|p_\theta)
=\nabla_\theta H(q,p_\theta).
$$

$$
\Delta D_{\mathrm{KL}}=\Delta H(q,p_\theta).
$$

因此减去目标熵并不是新的优化技巧。它主要改善不同监督分布之间的**绝对损失解释**。对于候选数量、标签质量或任务类型不同的切片，KL 仍需分层比较，不能把它当作天然可比的难度分数。

### 8.3 为什么 Loss 下降不等于 Accuracy 上升？

CE 是连续概率信号，而 Accuracy 是离散决策信号。

$$
\mathrm{Acc}=\frac1N\sum_{i=1}^{N}\mathbf1\left[\arg\max_k p_{\theta,k}(x_i)=y_i\right].
$$

CE 会响应所有正确候选概率变化，而 Accuracy 只关心预测是否跨过决策边界。

{{< figure src="penguin-loss-accuracy.webp" width="1536" height="1024" alt="戴圆眼镜的小企鹅同时看着一块连续变化的指针表盘和一块只标对错的记分牌。" caption="把交叉熵想成指针表，把准确率想成对错记分牌。正确选项的概率一变，表针就会动。只有最高概率的选项换了对错，记分牌才会变。" >}}

以下为构造的二分类例子：

| 样本 | 训练前正确候选概率 | 训练后正确候选概率 | 决策变化 |
| :--- | ---: | ---: | :--- |
| A | 0.51 | 0.49 | 对 → 错 |
| B | 0.51 | 0.49 | 对 → 错 |
| C | 0.01 | 0.90 | 错 → 对 |
| **Accuracy** | **66.7%** | **33.3%** | −33.3 个百分点（约） |
| **Mean CE / KL** | **1.984** | **0.511** | −1.473（约） |

C 的概率改善很大，足以让平均 CE 下降，但 A、B 各自跨过了错误决策边界，导致总体准确率下降。

**理论上两者并非毫无关系。** Piccolo Appendix B.1 Eq. (5) 给出硬目标下的错误率上界：若预测错误，至少有另一个候选概率不小于正确候选，因此 $p_y\leq1/2$。于是

$$
\mathbf1[\hat y\neq y]\leq\frac{-\ln p_y}{\ln 2}.
$$

对同一批样本取平均：

$$
\mathrm{ErrorRate}\leq\min\left(1,\frac{\overline{\ell_{\mathrm{CE}}}}{\ln2}\right).
$$

这只是上界，不表示平均 CE 每下降一点，实际错误率就一定下降。

### 8.4 Piccolo 的实际证据：Table 1

论文追踪同一组 341 道硬标签数据处理与 Agent 工作流问题：

| 阶段 | Mean KL（前 → 后） | 净正确题数变化 | 数据混合占比（前 → 后） |
| :--- | :--- | ---: | :--- |
| Earlier | 2.19 → 0.66 | +78 | 4.69% → 5.36% |
| Later | 0.66 → 0.64 | −13 | 5.36% → 5.14% |

两个阶段的 Mean KL 均下降，但后一个阶段的正确题数反而减少。因为这些题目采用硬目标，表中的 KL 就等于 CE。

Agent 综合这些变化调整后续数据配比。表中的占比变化来自多个任务桶的联合更新，并不能单独证明这个切片的占比变化导致了准确率变化。论文未在该表中提供初始正确题数，因此不应推算绝对准确率。

来源：[§3.2 Table 1](https://arxiv.org/html/2611.24651#S3.SS2)；[Appendix D.4](https://arxiv.org/html/2611.24651#A4.SS4)。

### 8.5 从概率反馈到数据行动

Piccolo 将训练轨迹、反复推理结果和数据统计对齐到 Semantic Slice（例如领域、能力、数据来源、监督形式与候选数量），形成以下闭环：

<figure class="feedback-flow" aria-label="Piccolo 的训练反馈流程">
  <ol>
    <li><strong>记录预测</strong><span>候选概率、CE / KL 和逐题决策</span></li>
    <li><strong>按切片诊断</strong><span>对齐修复、退步和数据覆盖情况</span></li>
    <li><strong>修改并验证</strong><span>调整数据，重新训练并用固定题集评测</span></li>
  </ol>
  <figcaption>实验结果写入研究记录，并作为下一轮选择数据和设计实验的依据。</figcaption>
</figure>

对固定硬标签诊断集合，可以定义修复数 $R$ 与退步数 $G$：

$$
R=\sum_i\mathbf1[\hat y_i^{\mathrm{before}}\ne y_i,\ \hat y_i^{\mathrm{after}}=y_i],
$$

$$
G=\sum_i\mathbf1[\hat y_i^{\mathrm{before}}=y_i,\ \hat y_i^{\mathrm{after}}\ne y_i],
$$

$$
\Delta\mathrm{Acc}=\frac{R-G}{N}.
$$

CE / KL 刻画概率拟合，修复与退步刻画离散决策变化，数据统计帮助定位可能原因。下表是基于论文机制整理的诊断假设，并非论文定义的固定规则：

| 观测信号 | 可能的解释 | 下一步可验证的行动 |
| :--- | :--- | :--- |
| KL 低且正确率高 | 样本可能已充分掌握 | 测试去除冗余数据或增加难例 |
| KL 持续偏高且正确率低 | 能力不足、难度过高或标签有误 | 检查错例与标签，定向补充数据 |
| KL 下降但退步数超过修复数 | 概率改善与决策边界变化不一致 | 追踪边界附近样本，检查类别混合和 replay |
| 某能力数据覆盖不足 | 潜在的数据供给缺口 | 定向检索、合成或重平衡 |

比较不同 checkpoint 时，应固定诊断样本 ID、输入、目标、候选映射与评测协议。滚动训练窗口中的平均 Loss 则受样本构成变化影响，不能与固定集合的轨迹混为一谈。

### 8.6 对 Model × Data AutoResearch 的启发

Piccolo 已经利用候选概率、语义切片和实验结果驱动模型与数据协同演化。CE / KL 是有价值的细粒度反馈，但它们描述的是已观察到的输出行为，不直接解释某项模型改动在其他数据配方上的收益。

进一步的研究问题是：能否利用短训练阶段的损失轨迹、决策修复/退步、内部表征或梯度等信号，预测未测试模型–数据组合的效果，从而减少错误淘汰和无效训练？这些是待验证的研究假设，而不是 Piccolo 已经证明的结论。

---

## 公式速查

$$
\begin{gathered}
I(p)=-\ln p,\qquad H(q)=-\sum_i q_i\ln q_i,\\
H(q,p)=-\sum_i q_i\ln p_i,\\
D_{\mathrm{KL}}(q\|p)=H(q,p)-H(q),\\
\frac{\partial\mathcal L_{\mathrm{CE}}}{\partial z_k}=p_k-q_k.
\end{gathered}
$$

- **训练：** 最小化 CE，学习目标概率分布。
- **诊断：** 软标签扣除目标熵，用 KL 分离分布拟合差距。
- **评测：** 联合观察 KL、Accuracy、Repair、Regression 与覆盖统计。
- **科研：** 将诊断发现转化为可验证的模型或数据改动，而非由单一 Loss 自动推导因果结论。

## 接着读

交叉熵和正向 KL 只差一个固定的目标熵。蒸馏中也能反过来，从学生模型的分布出发计算 KL。两种方向各在平均什么，可以接着看[《从信息论到 On-Policy Distillation：一次完整的推导》]({{< relref "opd-derivation" >}})。

## 参考资料

1. Ling, Z. et al. (2026). *Piccolo: Co-Evolving Decision Models and Data through Recursive Self-Improvement*. arXiv:2611.24651v1. [Abstract](https://arxiv.org/abs/2611.24651) · [HTML full text](https://arxiv.org/html/2611.24651) · [Project page](https://decisionplayground.agentscope.io/piccolo.html).
2. Shannon, C. E. (1948). *A Mathematical Theory of Communication*. Bell System Technical Journal, 27, 379–423, 623–656.
3. Kullback, S., & Leibler, R. A. (1951). *On Information and Sufficiency*. The Annals of Mathematical Statistics, 22(1), 79–86.
