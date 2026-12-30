# Exam check-in

Check students into an exam with your iPhone. Scan the student card, see at once whether the person is on your list, and, if you like, give them a random seat.

**Use it here: <https://chatw.ch/exam-checkin/>.** It's free, and there's nothing to install on your computer and no account.

<p>
<img src="images/phone-scan.png" width="230" alt="iPhone: a scanned student card, with the student's name and the request to scan a seat slip">
<img src="images/phone-checked-in.png" width="230" alt="iPhone: a scanned seat slip, and the message that the student is checked in at seat B5">
</p>

**New here?** The [tutorial](TUTORIAL.md) takes you through a small exam with made-up students, in about 15 minutes. All the files you need are provided.

## What it does
- **Checks who is there.** Scan the barcode on the student card, let the phone read the text on the card, or tick names in a list.
- **Gives out seats, if you want that.** Hand out shuffled seat slips, or let the app draw the seats beforehand.
- **Works without internet** at the exam.
- **Works with several phones**, for example one at each door. The computer puts the lists together afterwards.
- **Shows who sits where** on a floor plan, and gives you an attendance list for Excel.

![Computer: floor plan with the names of the students on their seats, and the list below](images/checked-in.png)

## Where does the student data go?
Nowhere. The website only delivers the empty app. Your student list stays in the files you save and on the phones you put it on. The app never sends it to a server, and the pages tell the browser to block connections to other websites. After the exam, one button deletes everything from the phone.

You are still responsible for the files themselves. Check your university's rules before you send them by e-mail or store them in a cloud.

## What you need
- **An iPhone** for scanning. Other phones have not been tested.
- **A computer** to prepare the exam and to see the results. It was built and tested on a Mac.
- **Your student list as a CSV file** with a student number and a name for each student. Excel and Numbers can save a table as CSV.
- **Student numbers with 8 digits.** Scanning was tested with cards of the University of Zurich, whose barcode contains the student number. With other cards, try one first on the [scanner test page](https://chatw.ch/exam-checkin/scan-test.html). Ticking names in the list works in any case.

## Put the app on your iPhone (once)
1. Open <https://chatw.ch/exam-checkin/> in Safari.
2. Tap the Share button, then **Add to Home Screen**.
3. Open **Check-in** from the Home Screen. Wait until it says "Ready to work without internet".

## Before the exam, on the computer
1. Open <https://chatw.ch/exam-checkin/> and stay on **Prepare exam**.
2. Give the exam a name and drop in your student list. Look at the example student shown below it: are last name, first name and number right?
3. Choose the seating:
   - **No seats:** you only want to know who is there.
   - **Shuffled slips:** print the seat slips, cut them and shuffle them. Every student gets one at the door.
   - **Assigned beforehand:** the app draws a seat for every student. The phone shows it at check-in.
4. Choose a room under **Load a plan**, or describe your own by typing one line for each row, starting at the front: `o` is a seat, `x` a seat that stays empty, `s` a spare seat, `_` an aisle. The picture next to it changes as you type. **Save empty plan as picture** gives you an image for your slides. **Save plan as text file** keeps your own plan for next time: open the file and copy its text into the floor plan field.
5. Click **Save exam file for the phones** and send this file to every phone, for example with AirDrop.

Something changed? Open the saved exam file again, change it, and save it. Check-ins that were already made still fit.

![Computer: preparing an exam](images/prepare.png)

## At the door, on the iPhone
1. Tap **Open exam file**, and give each phone its own name, such as "Door A".
2. Hold the barcode on the back of the card in the frame.
3. **Compare the face with the card.** The app only knows the card, not the person.
4. Tap **Check in**, or scan the seat slip you hand out. A chime tells you that it worked.

- **The barcode doesn't work?** Hold the front of the card in the frame and tap **Read card text**, or find the name under **Students**.
- **Not on the list?** The app warns you in red. You can still add the person with a note.
- **Wrong person?** Tap **Undo**, or untick the name under **Students**.
- **No chime?** Tap the screen once. iPhones allow sound only after a touch.

As a backup, bring a printed student list.

## After check-in
1. On each phone, tap **Exam**, then **Export check-ins**, and send the file to your computer.
2. On the computer, open **Checked-in** and drop in the files from all phones.
3. If a seat was given out twice, the page asks you who sits there.
4. Click a seat to find the student, or a student to find the seat.
5. **Export CSV** gives you the attendance list. **Save merged file** keeps everything, including your corrections.
6. On each phone, tap **Exam**, then **Delete exam data from this phone**.

## Updates
Swipe the app away and open it again, or tap **Check for updates** at the bottom of the **Exam** page. Your check-ins stay. Don't delete the app from the Home Screen before you have exported them: that deletes them too.

## Questions or problems?
[Open an issue](https://github.com/chatchavan/exam-checkin/issues). Please never attach real student data.

This is a personal project, not an official service of any university.

## For developers
Plain HTML and JavaScript without a build step. The rooms under **Load a plan** are text files in [`plans/`](plans/README.md). `CLAUDE.md` describes the structure and the tests. To run it on a Mac, double-click `Ω start_server - exam check-in.command`.

License: [MIT](LICENSE). The bundled libraries keep their own licenses, see [vendor/README.md](vendor/README.md).
