# Try the app with five people

## What this is

You sit beside one person at your laptop. You read a small job aloud, such as "Class is over. Give your feedback." They try to do it in the app **without your help**. You watch and write down where they get stuck. Then you do the same with the next person.

**What you are testing:** can somebody who has never seen After Bell use it alone? You know the app too well to notice what is confusing. They will show you.

You are not testing the person, the assistant's voice or the notes. In practice mode the notes and calls are always the same sample.

**Who:** five people who haven't seen the app, such as 3 teachers or tutors and 2 parents. **Time:** about 10 minutes each.

There are two roles:

| You | The other person |
| --- | --- |
| Read each job aloud, watch, and write | Uses the mouse and does the job |
| Don't point or explain | Pretends to be a teacher, and in job 5 also a parent |

## Step 1. Get the laptop ready, before each person

1. If the app is running, press **Ctrl+C** in its window.
2. In **PowerShell**, in the project folder, run this. Use `test-1` for the first person, `test-2` for the second, and so on.

   ```powershell
   $env:REAL_CALLS="false"; $env:MOCK_MODE="true"; $env:DATA_DIR="data/test-1"; npm run dev
   ```

   Each person gets an empty app. Your own data is safe and no credits are spent.
3. Open two browser windows **side by side**:
   - Left, the teacher's screen: http://localhost:3000/home
   - Right, the parent's phone: http://localhost:3000/parent-phone
4. On the right, connect the phone yourself: number `0000000004`, PIN `1104`. It should say **Ready for calls** for Farah Khan, who is Kabir's parent.
5. Have the results table at the end of this page ready, on paper or on your phone.

## Step 2. Say this to the person

> "This app helps a teacher tell parents about their child after class. You are the teacher. I'll give you six small jobs. Please say aloud what you are thinking. I'm testing the app, not you, so nothing you do is wrong. I won't help at first, because I want to see where the app is confusing. It's a practice version: the calls are samples and have no sound. May I take notes?"

## Step 3. Give the six jobs, one at a time

For each job, read the **Say** line aloud, then stay quiet. The **Right way** is only for you. Don't show it.

If they are stuck for one minute, give one small hint and mark **H**.

### Job 1. Record feedback

- **Say:** "Class is over. Tell the app how your students did."
- **You are checking:** do they find how to record?
- **Right way:** **Record Your Class** → **Start Recording** → say anything for a few seconds → **Stop Recording** → **Make Notes**. If the browser asks, they allow the microphone.
- **Y if:** they reach the page "Which voice is yours?"
- **Note:** the notes won't match what they said, because this is a sample class. If they ask, tell them so.

### Job 2. Check and approve the notes

- **Say:** "Check these notes and get them ready for the parents."
- **You are checking:** do they understand that the teacher approves before a parent hears anything? Do they notice that there are two Riyas?
- **Right way:** **This Is Me** on the first voice → choose **Riya Verma** or **Riya Sharma** → press the **Approve** button at the bottom.
- **Y if:** the notes say **Approved**, and they chose a Riya.

### Job 3. The serious note

- **Say:** "Look at Neha's note. What will happen with it?"
- **You are checking:** is it clear that serious matters are never sent to a parent?
- **Right way:** nothing to press. They read the red box and answer.
- **Y if:** they say something like "The teacher handles it, and no parent is called."

### Job 4. Send a fee message

- **Say:** "Tell Kabir's parent that the exam fee is due on Friday."
- **You are checking:** can they send a message to one parent, and not to the whole class?
- **Right way:** **Messages** at the top → type the message → **Fee** → tick **Kabir Khan** only → **Check the Message** → **Approve for 1 parent**.
- **Y if:** it says **Approved for 1 parent**.

### Job 5. Call the parents

- **Say:** "Now let the app call the parents. The window on the right is the phone of Kabir's parent. When it rings, answer it."
- **You are checking:** do they find the call list? Do they understand the call?
- **Right way:** **Call list** at the top → **Start Calls** → on the right, **Answer** within 30 seconds. Then only watch and read: both sides of the call play by themselves for about 20 seconds.
- **Y if:** the phone says **Call ended**.
- **Missed the 30 seconds?** Press **Start Calls** again. It isn't their mistake.
- **Then ask:** "What did the assistant tell the parent?" The answer is Kabir's test, and the fee.

### Job 6. Read the report and answer

- **Say:** "Go back to the teacher's window. What did Kabir's parent want to know? Give them an answer."
- **You are checking:** do they find the question, and see that the teacher has to answer it?
- **Right way:** **Report** at the top → "Can I pay the fee online?" → type an answer → **Approve Answer**. The report needs a few seconds after the call to show it.
- **Y if:** they send an answer.

## Step 4. Ask four questions

Write down their own words.

1. "What was the most confusing part?"
2. "Would you trust this app to call a parent? Why?"
3. "If you were the parent, how would you feel about this call?"
4. "From 1 to 5, how likely are you to use it?"

## Step 5. Fill in one row

**Y** = did it alone. **H** = needed a hint. **N** = couldn't do it. Write no real names or phone numbers.

The first row is an example. Delete it when you start.

| Person | Role | Job 1 | Job 2 | Job 3 | Job 4 | Job 5 | Job 6 | 1 to 5 | What confused them |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Example | Tutor | Y | H | Y | Y | N | Y | 4 | Didn't see the two Riyas. Looked for calls on Home |
| 1 | | | | | | | | | |
| 2 | | | | | | | | | |
| 3 | | | | | | | | | |
| 4 | | | | | | | | | |
| 5 | | | | | | | | | |

## Step 6. After all five

1. Close that PowerShell window and open a new one, so the app uses your own data again.
2. Look down each job's column. **An N, or an H from two or more people, is worth fixing.** One person's opinion can wait.
3. List the problems here.

| Problem | How many people | Owner | Fixed? |
| --- | --- | --- | --- |
| | | | |
