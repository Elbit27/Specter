from rest_framework.decorators import api_view
from rest_framework.response import Response
from django.db.models import Count
from datetime import timedelta, date
from django.utils import timezone
from schedule.models import Poma
from django.shortcuts import render
import calendar
from django.contrib.auth.decorators import login_required
from django.db.models.functions import TruncDate
from goal.models import Goal




def report_page(request):
    return render(request, 'report/report.html')



@login_required
@api_view(['GET'])
def report_data(request):
    period = request.GET.get('period', 'week')
    offset = int(request.GET.get('offset', 0))
    today = timezone.now().date()

    if period == 'week':
        start_date = today - timedelta(days=today.weekday()) + timedelta(weeks=offset)
        end_date = start_date + timedelta(days=6)
    elif period == 'month':
        # Вычисляем первый день месяца без циклов
        total_months = today.year * 12 + (today.month - 1) + offset
        year, month = divmod(total_months, 12)
        start_date = date(year, month + 1, 1)
        last_day = calendar.monthrange(year, month + 1)[1]
        end_date = date(year, month + 1, last_day)
    elif period == 'year':
        year = today.year + offset
        start_date = date(year, 1, 1)
        end_date = date(year, 12, 31)
    else:
        return Response({"error": "Invalid period"}, status=400)

    # Группируем по конкретным датам, а не по дням недели
    queryset = (
        Poma.objects
        .filter(created_at__date__gte=start_date, created_at__date__lte=end_date)
        .annotate(date=TruncDate('created_at'))
        .values('date')
        .annotate(count=Count('id'))
        .order_by('date')
    )

    # Для недели вернем старый формат (Mon, Tue...), для остального — даты
    if period == 'week':
        days_map = {0: 'Mon', 1: 'Tue', 2: 'Wed', 3: 'Thu', 4: 'Fri', 5: 'Sat', 6: 'Sun'}
        data_dict = {day: 0 for day in days_map.values()}
        for item in queryset:
            weekday_name = days_map[item['date'].weekday()]
            data_dict[weekday_name] += item['count']
        result = [{'day': k, 'count': v} for k, v in data_dict.items()]
    else:
        # Возвращаем [{'date': '2026-05-01', 'count': 5}, ...]
        result = list(queryset)

    return Response(result)


@login_required
@api_view(['GET'])
def report_detail(request):
    # Добавляем select_related, чтобы избежать проблемы N+1 запросов
    pomas = Poma.objects.select_related('item').all().order_by('-created_at')

    result = []
    for p in pomas:
        result.append({
            "id": p.id,
            "date_display": p.created_at.strftime('%d %b %Y'),
            "time_display": p.created_at.strftime('%H:%M'),
            "item_name": p.item.name,  # Теперь это сработает быстро
            "task_label": "Specter",
            "duration": 60
        })
    return Response(result)


@login_required
def monthly_report(request):
    now = timezone.localtime()
    last_month_date = now.replace(day=1) - timedelta(days=1)

    year = int(request.GET.get('year', last_month_date.year))
    month = int(request.GET.get('month', last_month_date.month))

    # 1. Помидорки за выбранный месяц
    pomas = Poma.objects.select_related('item').filter(
        item__user=request.user,
        created_at__year=year,
        created_at__month=month,
    )

    total_pomas = pomas.count()
    day_count = calendar.monthrange(year, month)[1]
    average_poma_per_day = round(total_pomas / day_count, 1) if total_pomas > 0 else 0

    items_stats = (
        pomas.values('item__name')
        .annotate(count=Count('id'))
        .order_by('-count')
    )

    # 2. Завершённые за этот месяц цели
    completed_goals = Goal.objects.filter(
        user=request.user,
        is_archived=True,
        updated_at__year=year,
        updated_at__month=month,
    ).order_by('-updated_at')

    # Навигация по месяцам
    current_month_start = date(year, month, 1)
    prev_month_date = current_month_start - timedelta(days=1)
    next_month_date = (current_month_start + timedelta(days=32)).replace(day=1)
    has_next = next_month_date <= now.date().replace(day=1)
    month_name = current_month_start.strftime('%B')

    return render(request, 'report/monthly_report.html', {
        'month_name': month_name,
        'year': year,
        'average_poma_per_day': average_poma_per_day,
        'items_stats': items_stats,
        'completed_goals': completed_goals,
        'prev_year': prev_month_date.year,
        'prev_month': prev_month_date.month,
        'next_year': next_month_date.year,
        'next_month': next_month_date.month,
        'has_next': has_next,
    })
