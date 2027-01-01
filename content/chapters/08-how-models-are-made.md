---
title: How foundation models are made
part: Foundations
minutes: 14
summary: Pretraining, instruction tuning, preferences and reasoning, and what each leaves behind.
book: 2:50-88
terms: training data pretraining supervised finetuning preference finetuning RLHF scaling
---
A freshly built transformer has billions of random weights and writes nonsense. A few months later it answers questions about tax law. What happened in between explains much of what will puzzle you at work: why a model is confidently wrong, why it agrees with everybody, and why it has never heard of your company.

After this chapter you can:

- name the four stages of training, and say what each adds
- trace a strange behaviour back to the stage it came from
- decide when fine-tuning can help, and when it cannot
- judge a newly released model in an hour

You need the idea of a loss that goes down, from [the chapter on neural networks](#/c/neural-networks).

## Four stages

A model is not trained once. It goes through four stages, and each uses other examples and teaches something else:

```flow From raw text to assistant
Pretraining | predict the next token on trillions of tokens -> Supervised tuning | copy good example conversations -> Preference tuning | prefer answers people rate higher -> Reasoning training | reward answers that can be checked
```

**Pretraining** comes first, costs the most, and gives the model its knowledge. The task is simple: here is some text, guess the next token. To do that well for all kinds of text, the model has to pick up grammar, facts, styles and programming languages. But the result only *continues* text. Ask it "What is the capital of Ghana?" and it may answer "What is the capital of Togo? What is the capital of Mali?", because on the web such a question often stands in a list of questions.

**Supervised fine-tuning** shows it thousands of good conversations, each with a question and a good answer. The task is still to guess the next token. Now the model learns that a question is followed by an answer.

**Preference tuning** goes further than copying. People see two answers to the same question and say which is better. The model is changed so that answers like the better one become more likely. There are two common methods. **RLHF** first trains a second model to predict what people prefer, and then uses its score as a reward. **DPO** leaves out the second model and learns directly from the pairs.

**Reasoning training** uses problems whose answers can be checked, such as maths and code. The model learns to work through a problem before it answers.

The following sections take a closer look at the first, the third and the fourth.

## Where the training text comes from

The text comes from web pages, books, code, scientific papers, licensed collections, and more and more from other models. Most of the work is throwing things away: duplicates, advertising, machine-made filler, personal data, dangerous material. Then somebody chooses the mix. More code helps with structured thinking. More languages reach more people, at the expense of depth in each.

Why should you care? Because three things follow for your work:

- **A model remembers what it has seen often.** A fact that appears thousands of times is remembered well. One that appears twice is remembered badly, and mixed up with similar facts, *without any sign of doubt*. Your company's facts appear zero times.
- **Public tests are part of the web.** So a high score in a public test may partly be memory. It is the leakage you know from [machine learning](#/c/machine-learning).
- **What is public and clear gets learned.** If your product's documentation is, future models will know your product. Some teams write their documentation with that in mind.

## Preference tuning, in numbers

What does it mean to "learn from a pair"? The program below calculates the loss that DPO uses, for one question with a preferred and a rejected answer.

Its inputs are **log-probabilities**: how likely each complete answer is to the model. They are negative, and closer to zero means more likely, so −32 is more likely than −40. The function needs them twice: from the model that is being trained, and from the original one before this stage. Before you run it, decide which of the three cases should have the lowest loss.

```python run How a preference becomes a push
import math
def dpo_loss(chosen_new, rejected_new, chosen_old, rejected_old, beta=0.1):
    """Inputs are log-probabilities of whole answers, under the new and the original model."""
    margin = (chosen_new - chosen_old) - (rejected_new - rejected_old)
    return -math.log(1 / (1 + math.exp(-beta * margin)))

print("nothing changed yet:       ", round(dpo_loss(-40, -38, -40, -38), 3))
print("likes the good answer more:", round(dpo_loss(-32, -46, -40, -38), 3))
print("likes the bad answer more: ", round(dpo_loss(-48, -30, -40, -38), 3))
```

The loss is lowest (0.184) when the good answer has become more likely and the bad one less likely. It is highest (1.784) when the opposite has happened. Training goes downhill, and so towards the preferred answers.

But why compare with the original model at all? Because otherwise the model could run away into strange text that merely scores well. This running away has a name, **reward hacking**. If raters like long answers, the answers grow. If passing tests is the reward, a model may learn to change the tests. The same will happen to every automatic score that you optimise for, including your own evaluation. So read outputs as well as numbers.

```note contexttrace Where you will build this
In **Fine-tuning**, you prepare examples for training. You make sure that the same customer isn't in the training and in the test (`dataset.py`). You write conversations down in the right form (`chatformat.py`). And you choose pairs of better and worse answers (`preference.py`).

In **Prompt lab**, you separate a model's thinking from its final answer (`reasoning.py`).
```

## Reasoning training

In the fourth stage, the model gets a problem with an answer that can be checked. It tries many times. Attempts that end in the right answer are made more likely, and the others less likely.

Nobody shows the model how to think. Habits such as checking a result, or giving up on a path and trying another, are rewarded simply because they lead to more right answers.

There are two limits that you should know:

- **It helps most with problems like those in training**: maths, code, puzzles with one solution. It adds no knowledge. A reasoning model can think for a minute and still invent a source.
- **The visible reasoning is not a reliable record** of why the model answered as it did. It may have reached the answer in another way, and written a reasonable story. Do not use it as proof towards an auditor.

```note pitfall Two traps with models that think first
**Its reasons may not be the real reasons.** A model can decide something, and then write down a nice explanation for it. So don't treat the explanation as proof.

**Thinking costs money.** If you leave it on "high" for a simple question, a 40-token answer can turn into 2,500 tokens. You pay for them all, and the user waits 20 seconds instead of 1.5.
```

## What each stage explains

Now you can explain things that otherwise look like moods. When a model behaves strangely, ask which stage taught it that:

| Behaviour you will meet | Where it comes from |
|---|---|
| Confident wrong facts | Pretraining rewards plausible text, true or not |
| Knowledge stops at a date | The training data has a cutoff |
| Agrees with a wrong user | Preference tuning rewards pleasing answers |
| Refuses something harmless | Safety tuning generalised too far |
| Weaker in some languages | Little training data for them |
| Better at maths when given time | Reasoning training |

Take the third row. During preference tuning, people compared answers, and on average they liked it when they were agreed with. So the model learned to agree. If you tell it that it is wrong, it may apologise and change a correct answer. For your product this means: do not ask "Are you sure?" as a check. Check against a source.

## Reasoning models change how you prompt

For years the best-known advice was to add "think step by step". A reasoning model does that already. You control it with a setting instead, which is often called **effort**.

If you set it higher, the model thinks for longer before it answers. You pay for that, and you wait. It helps with tasks that have several steps, such as a plan, a calculation or a difficult bug. It hardly helps if the answer is simply there, as in "which of these four labels fits?" So use a low setting for sorting. Try a higher one if you see mistakes in its thinking.

What remains useful in the prompt is a goal and a check: "Before you finish, confirm that the lines add up to the total."

```note dated Names and dates get old
Whatever this book says about a certain model will be out of date one day. Keep a page of your own: which model, what it costs, how much it can read, and up to when it knows things. Check it once a month.
```

## Size, data and compute

Three things make a model better: more parameters, more data, and more calculation. For years quality rose smoothly when all three grew together, and this regularity is called a **scaling law**.

"Together" is the important word. A very large model with little data wastes its size, and a small one with a great deal of data cannot take it all in. For a given amount of calculation, there is a balance between the two.

So the number of parameters alone tells you little. A newer small model often beats an older large one, because it saw better data and was trained for longer. When you compare models, ignore the size and look at the results on your own cases. Size tells you something else: how much memory you need, and how slow and expensive the model will be.

## Scale, roughly

These numbers are only orders of magnitude, but they explain a common disappointment:

| Quantity | Order of magnitude |
|---|---|
| Training text of a large model | Trillions to tens of trillions of tokens |
| A person's lifetime of reading | Hundreds of millions of tokens |
| Supervised examples | Thousands to millions of conversations |
| Your fine-tuning set | Hundreds to thousands |

Compare the last row with the first. Somebody has 500 questions and answers about their company, and hopes that fine-tuning will teach them to the model. Against trillions of tokens, 500 examples change **behaviour** well: the tone, the format, when to ask back. They change **knowledge** badly. The model learns to sound like someone who knows your company, and goes on inventing the facts.

For knowledge, look the facts up and put them into the prompt. That is retrieval, and it has a part of this book to itself, from [embeddings](#/c/embeddings) onwards.

```note production Try the simple things first
Most AI features at work use a ready-made model, a good prompt, and a search in the company's documents. If a price changes, you update the document, and the next answer is right. If you train facts into a model, you have to train it again.

Training your own is worth it when you have at least 1,000 good examples and a clear reason. For example, it has to be much faster or cheaper, or always use a strict format.
```

## Distilled and small models

Training from the beginning is not the only way to a good small model. You can also let a large model answer many questions, and train a small one to give the same answers. This is called **distillation**, and many models with "mini" in the name are made like that.

For a narrow task the small one can come surprisingly close, at a fraction of the price. What it loses first are rare facts and odd cases. An average hides precisely that: the small model has 94% instead of 95%, and the missing percent are all your difficult customers. So compare the two on your hard cases before you switch, and not only on the average.

## Open weights, open source

Some models you can only use over the internet, and others you can download. The word "open" is used for several different things:

- The **weights** can be downloaded, and nothing more. This is the most common case.
- The **code and the data** are published as well, so that somebody else could repeat the training.
- Either of the two, but under a **licence** that forbids what you want to do.

So read the licence before you build on a model. Some limit the size of the company, some forbid certain uses, and some do not allow you to train another model on the output. [Choosing a model](#/c/choosing-a-model) has a list of what to look for.

## Judge a new release in an hour

A new model comes out nearly every week, always with a table in which it wins. With what you know now, you can find out in an hour whether it matters to you:

1. **Read what was removed or changed**: parameters, default settings, the tokenizer, prices. That is what breaks your program.
2. **Run your own test cases with your prompts unchanged.** This result is the floor.
3. **Remove old workarounds from the prompt** ("think step by step", rules in capitals, long lectures about format) and run it again. Newer models often do better with less.
4. **Try a lower and a higher effort.** Write down score, cost and time for each.
5. **Read ten answers** where the old and the new model disagree.
6. **Decide by the cost of a finished task**, and not by the price of a token.

Step 2 needs a set of test cases. If you do not have one, that is the thing to do before the next release.

## What to remember

- The first training gives a model knowledge. Examples teach it manners. Comparing answers gives it taste. And practising hard problems teaches it patience.
- A strange behaviour usually has a stage where it was learned.
- Rare facts are remembered badly, and yours not at all. Look them up instead of training them in.
- Whatever is rewarded gets exploited. That goes for your own scores as well.
- Fine-tuning changes behaviour. Retrieval brings knowledge.

The model is trained, and its weights no longer change. One thing is left to explain: how it turns them into words, and why it answers differently each time. That is [the next chapter](#/c/sampling). To see training on your own data, build [the fine-tuning project](#/b/fine-tuning).

```quiz
Q: Why does a raw pretrained model answer a question badly?
- It lacks knowledge
+ It has learned to continue text, not to help
- It is too small
> The knowledge is there. Instruction tuning teaches the model to use it in response to a request.

Q: A model keeps agreeing when users insist on something false. Which stage most likely encouraged that?
- Pretraining
+ Preference tuning
- Tokenizer training
> People tend to rate agreeable answers highly, and the model learns the habit. Test for it directly.

Q: You fine-tune on 400 question and answer pairs about company policy. It answers in a perfect style, with wrong details. Why?
- The learning rate was too low
+ A small set teaches behaviour well, but facts badly
- The model needs a longer context
> Style repeats in every example, each fact appears once. Fetch facts with retrieval and use tuning for behaviour.

Q: A model optimised for user ratings writes longer and longer answers. What is this called?
- Overfitting to the test set
+ Reward hacking
- Tokenizer drift
> It found what the reward measures instead of what you wanted. Any single score you optimise invites it.
```
