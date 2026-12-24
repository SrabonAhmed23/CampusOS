"""Official MBSTU CSE Class Routine (Effective from: 26/09/2026) for every CSE Teacher profile."""
from datetime import datetime
from django.utils import timezone

ROUTINE_EFFECTIVE_FROM = "26/09/2026"

COURSE_TITLES = {
    "CSE-1101": ("Computer Fundamentals and Basic Programming", "3.00"),
    "CSE-1102": ("Basic Programming Lab", "1.50"),
    "CSE-1103": ("Electrical Circuit Analysis", "3.00"),
    "CSE-1104": ("Electrical Circuit Analysis Lab", "1.50"),
    "CSE-2101": ("Object Oriented Programming", "3.00"),
    "CSE-2102": ("Object Oriented Programming Lab", "1.50"),
    "CSE-2103": ("Data Structures and Algorithms", "3.00"),
    "CSE-2104": ("Data Structures and Algorithms Lab", "1.50"),
    "CSE-2105": ("Computer Organization and Architecture", "3.00"),
    "CSE-3101": ("Operating System", "3.00"),
    "CSE-3102": ("Operating System Lab", "0.75"),
    "CSE-3103": ("Computer Based Numerical Methods", "2.00"),
    "CSE-3104": ("Computer Based Numerical Methods Lab", "0.75"),
    "CSE-3105": ("Software Engineering", "3.00"),
    "CSE-3106": ("Software Pattern Design Lab", "0.75"),
    "CSE-3112": ("Relational Database Management Systems Lab", "0.75"),
    "CSE-3114": ("Java and Mobile Application Development Lab", "1.50"),
    "CSE-4101": ("Artificial Intelligence", "3.00"),
    "CSE-4102": ("Artificial Intelligence Lab", "1.50"),
    "CSE-4103": ("Digital Signal Processing", "3.00"),
    "CSE-4104": ("Digital Signal Processing Lab", "0.75"),
    "CSE-4105": ("VLSI Design", "2.00"),
    "CSE-4106": ("VLSI Design Lab", "0.75"),
    "CSE-4107": ("Engineering Statistics", "2.00"),
    "CSE-4109": ("Digital Image Processing", "2.00"),
    "CSE-4110": ("Digital Image Processing Lab", "0.75"),
    "CSE-4111": ("Technology Entrepreneurship & Management", "2.00"),
    "CSE-4113": ("IoT and Cloud Computing", "2.00"),
    "CSE-4114": ("IoT and Cloud Computing Lab", "0.75"),
    "CSE-4201": ("Network Security and Cryptography", "3.00"),
    "CSE-4203": ("Neural Networks and Machine Learning", "3.00"),
    "CSE-4204": ("Neural Networks and Machine Learning Lab", "1.50"),
    "CSE-4205": ("Distributed Operating Systems", "3.00"),
    "CSE-4207": ("Computer Vision", "3.00"),
    "CSE-4208": ("Computer Vision Lab", "0.75"),
    "CSE-4209": ("Technical Writing & Engineering Ethics", "2.00"),
}

SEMESTER_BATCH_MAP = {
    "1Y1S": ("1st Year 1st", "23rd Batch (2025-26)"),
    "2Y1S": ("2nd Year 1st", "22nd Batch (2024-25)"),
    "3Y1S": ("3rd Year 1st", "21st Batch (2023-24)"),
    "4Y1S": ("4th Year 1st", "20th Batch (2022-23)"),
    "4Y2S": ("4th Year 2nd", "19th Batch (2021-22)"),
}

# Map teacher initials to matching keywords/usernames/emails
TEACHER_INITIAL_MATCHERS = {
    "MHT": ("mehedi", "mehedi_cse", "cse_chairman", "talukder"),
    "MMR": ("motiur", "motiur_cse"),
    "MKN": ("mostofa", "mostofa_cse", "kamal nasir"),
    "MSH": ("sazzad", "sazzad_cse"),
    "MB": ("mahbuba", "mahbuba_cse"),
    "MHR": ("hadifur", "hadifur_cse", "cse_examctrl"),
    "MR": ("mahfuz", "mahfuz_cse", "cse_teacher1"),
    "DH": ("delowar", "delowar_cse"),
    "MSM": ("shisir", "shisir_cse"),
}

DAY_ORDER = {"Saturday": 0, "Sunday": 1, "Monday": 2, "Tuesday": 3, "Wednesday": 4, "Thursday": 5, "Friday": 6}

# (day, time_range, start_24h, semester_code, course_code, teacher_initial, room)
RAW_ROUTINE_SLOTS = [
    # SATURDAY
    ("Saturday", "12:00 PM - 12:50 PM", "12:00", "1Y1S", "CSE-1104", "MHT", "E-Lab"),
    ("Saturday", "1:45 PM - 2:25 PM", "13:45", "1Y1S", "CSE-1103", "MHT", "Room 339"),
    ("Saturday", "10:00 AM - 11:50 AM", "10:00", "2Y1S", "CSE-2104", "MHT", "Lab-02"),
    ("Saturday", "10:00 AM - 10:50 AM", "10:00", "3Y1S", "CSE-3105", "MSM", "Room 338"),
    ("Saturday", "11:00 AM - 12:50 PM", "11:00", "3Y1S", "CSE-3106", "MSM", "Lab-01"),
    ("Saturday", "11:00 AM - 11:50 AM", "11:00", "4Y1S", "CSE-4109", "MMR", "Room 339"),
    ("Saturday", "12:00 PM - 12:50 PM", "12:00", "4Y1S", "CSE-4103", "MB", "Room 339"),
    ("Saturday", "1:45 PM - 3:10 PM", "13:45", "4Y1S", "CSE-4104", "MB", "Lab-01"),
    ("Saturday", "11:00 AM - 11:50 AM", "11:00", "4Y2S", "CSE-4209", "DH", "Room 340"),
    ("Saturday", "12:00 PM - 12:50 PM", "12:00", "4Y2S", "CSE-4203", "MMR", "Room 340"),
    ("Saturday", "2:30 PM - 3:55 PM", "14:30", "4Y2S", "CSE-4204", "MMR", "Lab-02"),

    # SUNDAY
    ("Sunday", "11:00 AM - 11:50 AM", "11:00", "1Y1S", "CSE-1101", "MSH", "Room 339"),
    ("Sunday", "10:00 AM - 11:50 AM", "10:00", "2Y1S", "CSE-2105", "MHR", "Room 338"),
    ("Sunday", "12:00 PM - 12:50 PM", "12:00", "2Y1S", "CSE-2103", "MHT", "Room 341"),
    ("Sunday", "1:45 PM - 3:10 PM", "13:45", "2Y1S", "CSE-2104", "MHT", "Lab-02"),
    ("Sunday", "3:15 PM - 3:55 PM", "15:15", "2Y1S", "CSE-2101", "MSH", "Room 338"),
    ("Sunday", "9:00 AM - 9:50 AM", "09:00", "3Y1S", "CSE-3101", "MKN", "Room 339"),
    ("Sunday", "10:00 AM - 11:50 AM", "10:00", "3Y1S", "CSE-3102", "MKN", "Lab-02"),
    ("Sunday", "12:00 PM - 12:50 PM", "12:00", "3Y1S", "CSE-3103", "MB", "Room 339"),
    ("Sunday", "10:00 AM - 11:50 AM", "10:00", "4Y1S", "CSE-4111", "DH", "Room 341"),
    ("Sunday", "12:00 PM - 12:50 PM", "12:00", "4Y1S", "CSE-4101", "MSH", "Room 338"),
    ("Sunday", "1:45 PM - 2:25 PM", "13:45", "4Y1S", "CSE-4103", "MB", "Room 339"),
    ("Sunday", "2:30 PM - 3:55 PM", "14:30", "4Y1S", "CSE-4110", "MMR", "Lab-01"),
    ("Sunday", "11:00 AM - 11:50 AM", "11:00", "4Y2S", "CSE-4207", "MHT", "Room 340"),
    ("Sunday", "12:00 PM - 12:50 PM", "12:00", "4Y2S", "CSE-4201", "MR", "Room 340"),

    # MONDAY
    ("Monday", "10:00 AM - 10:50 AM", "10:00", "1Y1S", "CSE-1101", "MSH", "Room 340"),
    ("Monday", "11:00 AM - 12:50 PM", "11:00", "1Y1S", "CSE-1102", "MSM", "Lab-03"),
    ("Monday", "1:45 PM - 3:10 PM", "13:45", "1Y1S", "CSE-1102", "MR", "Lab-02"),
    ("Monday", "3:15 PM - 3:55 PM", "15:15", "1Y1S", "CSE-1103", "MHT", "Room 339"),
    ("Monday", "12:00 PM - 12:50 PM", "12:00", "2Y1S", "CSE-2103", "MHT", "Room 341"),
    ("Monday", "1:45 PM - 2:25 PM", "13:45", "2Y1S", "CSE-2101", "MSH", "Room 338"),
    ("Monday", "2:30 PM - 3:55 PM", "14:30", "2Y1S", "CSE-2102", "MSH", "Lab-01"),
    ("Monday", "10:00 AM - 11:50 AM", "10:00", "3Y1S", "CSE-3112", "MR", "Lab-01"),
    ("Monday", "12:00 PM - 12:50 PM", "12:00", "3Y1S", "CSE-3103", "MB", "Room 338"),
    ("Monday", "1:45 PM - 2:25 PM", "13:45", "3Y1S", "CSE-3105", "MSM", "Room 339"),
    ("Monday", "9:00 AM - 9:50 AM", "09:00", "4Y1S", "CSE-4113", "MKN", "Room 339"),
    ("Monday", "10:00 AM - 11:50 AM", "10:00", "4Y1S", "CSE-4114", "MKN", "Lab-02"),
    ("Monday", "12:00 PM - 12:50 PM", "12:00", "4Y1S", "CSE-4101", "MSH", "Room 340"),
    ("Monday", "1:45 PM - 2:25 PM", "13:45", "4Y1S", "CSE-4105", "MHR", "Room 340"),
    ("Monday", "2:30 PM - 3:10 PM", "14:30", "4Y1S", "CSE-4107", "MSM", "Room 340"),
    ("Monday", "3:15 PM - 3:55 PM", "15:15", "4Y1S", "CSE-4109", "MMR", "Room 340"),
    ("Monday", "10:00 AM - 10:50 AM", "10:00", "4Y2S", "CSE-4205", "DH", "Room 339"),
    ("Monday", "11:00 AM - 11:50 AM", "11:00", "4Y2S", "CSE-4207", "MHT", "Room 339"),
    ("Monday", "12:00 PM - 12:50 PM", "12:00", "4Y2S", "CSE-4201", "MR", "Room 339"),
    ("Monday", "2:30 PM - 3:10 PM", "14:30", "4Y2S", "CSE-4203", "MMR", "Room 339"),

    # TUESDAY
    ("Tuesday", "12:00 PM - 12:50 PM", "12:00", "1Y1S", "CSE-1101", "MSH", "Room 338"),
    ("Tuesday", "10:00 AM - 10:50 AM", "10:00", "2Y1S", "CSE-2101", "MSH", "Room 339"),
    ("Tuesday", "11:00 AM - 11:50 AM", "11:00", "2Y1S", "CSE-2105", "MHR", "Room 339"),
    ("Tuesday", "12:00 PM - 12:50 PM", "12:00", "2Y1S", "CSE-2103", "MHT", "Room 339"),
    ("Tuesday", "1:45 PM - 3:10 PM", "13:45", "2Y1S", "CSE-2102", "MSH", "Lab-01"),
    ("Tuesday", "9:00 AM - 9:50 AM", "09:00", "3Y1S", "CSE-3101", "MKN", "Room 340"),
    ("Tuesday", "10:00 AM - 11:50 AM", "10:00", "3Y1S", "CSE-3104", "MB", "Lab-01"),
    ("Tuesday", "1:45 PM - 3:10 PM", "13:45", "3Y1S", "CSE-3114", "MSM", "Lab-03"),
    ("Tuesday", "3:15 PM - 3:55 PM", "15:15", "3Y1S", "CSE-3105", "MSM", "Room 338"),
    ("Tuesday", "9:00 AM - 10:50 AM", "09:00", "4Y1S", "CSE-4102", "MHT", "Lab-02"),
    ("Tuesday", "11:00 AM - 11:50 AM", "11:00", "4Y1S", "CSE-4101", "MSH", "Room 341"),
    ("Tuesday", "12:00 PM - 12:50 PM", "12:00", "4Y1S", "CSE-4103", "MB", "Room 341"),
    ("Tuesday", "1:45 PM - 2:25 PM", "13:45", "4Y1S", "CSE-4105", "MHR", "Room 339"),
    ("Tuesday", "2:30 PM - 3:55 PM", "14:30", "4Y1S", "CSE-4106", "MHR", "Lab-02"),
    ("Tuesday", "10:00 AM - 10:50 AM", "10:00", "4Y2S", "CSE-4205", "DH", "Room 340"),
    ("Tuesday", "11:00 AM - 11:50 AM", "11:00", "4Y2S", "CSE-4207", "MHT", "Room 340"),
    ("Tuesday", "12:00 PM - 12:50 PM", "12:00", "4Y2S", "CSE-4201", "MR", "Room 340"),
    ("Tuesday", "3:15 PM - 3:55 PM", "15:15", "4Y2S", "CSE-4203", "MMR", "Room 339"),

    # WEDNESDAY
    ("Wednesday", "1:45 PM - 2:25 PM", "13:45", "1Y1S", "CSE-1103", "MHT", "Room 339"),
    ("Wednesday", "9:00 AM - 9:50 AM", "09:00", "3Y1S", "CSE-3101", "MKN", "Room 338"),
    ("Wednesday", "10:00 AM - 11:50 AM", "10:00", "3Y1S", "CSE-3114", "MSM", "Lab-01"),
    ("Wednesday", "10:00 AM - 10:50 AM", "10:00", "4Y1S", "CSE-4113", "MKN", "Room 338"),
    ("Wednesday", "11:00 AM - 12:50 PM", "11:00", "4Y1S", "CSE-4102", "MHT", "Lab-02"),
    ("Wednesday", "2:30 PM - 3:10 PM", "14:30", "4Y1S", "CSE-4107", "MSM", "Room 338"),
    ("Wednesday", "9:00 AM - 10:50 AM", "09:00", "4Y2S", "CSE-4208", "MHT", "Lab-02"),
    ("Wednesday", "11:00 AM - 11:50 AM", "11:00", "4Y2S", "CSE-4205", "DH", "Room 340"),
    ("Wednesday", "12:00 PM - 12:50 PM", "12:00", "4Y2S", "CSE-4209", "DH", "Room 340"),
]


def resolve_teacher_initial(user) -> str:
    hay = f"{getattr(user, 'username', '')} {getattr(user, 'full_name', '')} {getattr(user, 'email', '')}".lower()
    for initial, keys in TEACHER_INITIAL_MATCHERS.items():
        if any(k in hay for k in keys):
            return initial
    return ""


def get_teacher_routine_for_user(user) -> dict:
    initial = resolve_teacher_initial(user)
    matched = [
        slot for slot in RAW_ROUTINE_SLOTS
        if initial and slot[5] == initial
    ]
    matched.sort(key=lambda s: (DAY_ORDER.get(s[0], 99), s[2]))

    items = []
    for day, time_range, start_24h, sem_code, course_code, t_init, room in matched:
        title, credit = COURSE_TITLES.get(course_code, (course_code, "3.00"))
        sem_label, batch_label = SEMESTER_BATCH_MAP.get(sem_code, (sem_code, ""))
        items.append({
            "day": day,
            "time": time_range,
            "start_24h": start_24h,
            "semester_code": sem_code,
            "semester_label": sem_label,
            "batch": batch_label,
            "course_code": course_code,
            "course_title": title,
            "credit": credit,
            "course": f"{course_code} {title} ({credit} Cr)",
            "room": room,
            "teacher_initial": t_init,
        })

    # Compute next upcoming class relative to current local day/time
    now = timezone.localtime(timezone.now())
    py_weekday_to_name = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
    today_name = py_weekday_to_name[now.weekday()]
    today_idx = DAY_ORDER.get(today_name, 0)
    now_hm = now.strftime("%H:%M")

    next_class = None
    best_score = None
    for item in items:
        d_idx = DAY_ORDER.get(item["day"], 0)
        delta_days = (d_idx - today_idx) % 7
        if delta_days == 0 and item["start_24h"] <= now_hm:
            delta_days = 7
        score = (delta_days, item["start_24h"])
        if best_score is None or score < best_score:
            best_score = score
            next_class = item

    return {
        "effective_from": ROUTINE_EFFECTIVE_FROM,
        "teacher_initial": initial,
        "teacher_name": getattr(user, "full_name", "") or getattr(user, "username", ""),
        "next_class": next_class,
        "routine": items,
    }
