# Tutorial: a small exam from start to finish

You are giving the exam "Introduction to Baking". Twelve students are registered, there are two doors, and every student gets a random seat. All names, numbers and cards are made up, so you can't break anything.

**You need** a computer, and an iPhone for part 2. No iPhone at hand? Do parts 1 and 3.
**Time:** about 15 minutes.

## Get the files
**[Download the sample files](https://chatw.ch/exam-checkin/sample/exam-check-in-sample.zip)** and double-click the downloaded file to unpack it. You get:

| File | What it is | Used in |
|---|---|---|
| `1-roster.csv` | the student list | part 1 |
| `2-exam-file.json` | the finished result of part 1, if you want to skip it | part 2 |
| `3-student-cards.pdf` | thirteen student cards to scan | part 2 |
| `4-seat-slips.pdf` | the seat slips | part 2 |
| `5-check-ins-Door-A.json` | what the phone at door A recorded | part 3 |
| `6-check-ins-Door-B.json` | what the phone at door B recorded | part 3 |
| `7-attendance.csv` | the finished attendance list, to compare | part 3 |

## Part 1: Prepare the exam (computer)
1. Open <https://chatw.ch/exam-checkin/>. You are on **Prepare exam**.
2. Type the name `Introduction to Baking`.
3. Drag `1-roster.csv` into the box under **Roster**. It should say "12 students", and show Jörg Müller-Zürcher as the first one.
4. Under **Seating**, leave **Shuffled slips** selected.
5. Under **Floor plan**, delete what is in the large field and type:
   ```
   A oo_oo
   B oo_oo
   C oo_oo
   D oo_oo

   E ss
   ```
   Four rows with an aisle in the middle appear, and two spare seats at the back. The page says: "16 seats and 2 spare for 12 students. 4 stay free."
6. Click **Save exam file for the phones**. Your browser downloads `Introduction to Baking - exam.json`.

For a real exam you would now click **Print seat slips**, then cut and shuffle them. Here, `4-seat-slips.pdf` has them ready.

## Part 2: Check students in (iPhone)
**Set up the phone**
1. If you haven't yet, open <https://chatw.ch/exam-checkin/> in Safari, tap Share, then **Add to Home Screen**. Open **Check-in** from the Home Screen.
2. Send the exam file from part 1 (or `2-exam-file.json`) to the iPhone, for example with AirDrop, and save it in **Files**.
3. In the app, tap **Open exam file** and choose it. Name the phone `Door A`.

**Check in Jörg**

4. Open `3-student-cards.pdf` and `4-seat-slips.pdf` on the computer, large enough to scan from the screen. Printing them works too.
5. In the app, tap **Scan** and hold the barcode of Jörg Müller-Zürcher in the frame. His name appears.
6. Now scan any seat slip. You hear a chime, and the count goes to "1 of 12".

**Try what can go wrong**

7. **Scan Jörg again.** The app says that he is already checked in. Tap **OK**.
8. **Scan Zoé's card, then the slip you gave Jörg.** The app says that the slip is already used. Scan another one.
9. **Pretend that Anna's barcode is damaged.** Hold the front of her card in the frame and tap **Read card text**. Then scan a slip.
10. **Scan Sam Stranger, on the last page.** Sam is not on the list. Add the name and a note such as "registration unclear", then scan the slip E1 or E2, a spare seat.
11. **Forgotten card:** tap **Students** and tick Lena Meier. The app asks for her slip.

**Finish**

12. Tap **Exam**, then **Export check-ins**, and send the file to your computer.

You can drop your own file into the page in part 3. For the steps below, use the two provided files, because they contain a problem for you to solve. Don't mix the two: they belong to different exams, and the page will tell you so.

## Part 3: See who sits where (computer)
1. On the computer, click **Checked-in** at the top.
2. Drag `5-check-ins-Door-A.json` and `6-check-ins-Door-B.json` into the box together. The page says "12 of 13 present": the twelve registered students and Sam, but someone is missing.
3. **Solve the conflict.** Seat B2 was given out twice, once at each door. You walk over and see Mia Rossi sitting there. Choose Mia and click **Save decisions**.
4. Anna Example now has no seat. She tells you that she sits in B1. Click her name in the list, and choose **B1** next to **Seat**.
5. **Who sits in C3?** Click the seat. The student is highlighted in the list.
6. **Who is missing?** Click the column title **Time**: Yuki Tanaka is at the end of the list.
7. Click **Export CSV** and open the file in Excel or Numbers. It should look like `7-attendance.csv`.

## Clean up
On the iPhone, tap **Exam**, then **Delete exam data from this phone**. On the computer, delete the sample files. The web page itself keeps no student data.

Ready for a real exam? The [guide on GitHub](https://github.com/chatchavan/exam-checkin#readme) has the short version of all steps.
