**Reading only · 2 minutes.** There is nothing to code or submit here. You’ll start writing code in the next stage.

## Who fixes the file?

Imagine telling a chatbot that the `add` function in `calc.{{extension}}` subtracts instead of adding. It might suggest changing a sign. When you close the conversation, the file is still the same.

A **coding agent** can make that change if you give it access to the file. The model proposes an action. The program around it decides whether to allow the action, carries it out and tells the model what happened.

That distinction matters. If the model asks to open a file that doesn’t exist, who finds out first? Your program does. The model learns about it when it receives the result.

## What does an AI gateway do?

Different services can host different models. A **gateway** gives your program one way to reach several of them. Your agent specifies which model to consult. The gateway routes the request and returns the response.

OpenRouter plays that role in this project. Tests use a local simulator, so you can finish the project without an account or credits.

## What you’ll build

You’ll build an agent in {{language}} that accepts a task in the terminal and can read and edit files. You decide which tools it may use and when it must stop.

Select **Mark as read and continue** to start your first task.
