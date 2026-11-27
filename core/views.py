from . import serializers
import json

from django.http.response import JsonResponse
from django.shortcuts import render
from django.utils import timezone
from django.views.decorators.http import require_POST
from django.contrib.auth.decorators import login_required

from rest_framework.permissions import IsAuthenticated
from rest_framework import viewsets, status
from rest_framework.response import Response
from rest_framework.decorators import action

from schedule.models import Item, Poma
from profiles.models import TelegramProfile, Avatar




def frontpage(request):
    items = Item.objects.all().filter(user=request.user, is_archived=False).order_by('-created_at')
    return render(request, 'core/frontpage.html', {'items': items})


@login_required
@require_POST
def add_poma_from_timer(request):
    try:
        data = json.loads(request.body)
        item_id = data.get('item_id')
        item = Item.objects.get(id=item_id, user=request.user)

        day_name = timezone.localtime().strftime('%A')
        Poma.objects.create(item=item, day=day_name)

        return JsonResponse({'status': 'ok', 'item_name': item.name})
    except Item.DoesNotExist:
        return JsonResponse({'status': 'error', 'message': 'Предмет не найден'}, status=404)
    except Exception as e:
        return JsonResponse({'status': 'error', 'message': str(e)}, status=400)


@login_required
def profile(request):
    try:
        tg_profile = TelegramProfile.objects.get(user=request.user)
        telegram_username = tg_profile.telegram_username

    except TelegramProfile.DoesNotExist:
        telegram_username = ""

    avatar_object, created = Avatar.objects.get_or_create(user=request.user)
    avatar = avatar_object.avatar


    context = {
        'user': request.user,
        'telegram_username': telegram_username,
        'avatar': avatar,
    }
    return render(request, 'core/profile.html', context)


class TelegramProfileViewSet(viewsets.ModelViewSet):
    permission_classes = (IsAuthenticated,)
    serializer_class = serializers.TelegramProfileSerializer

    def get_queryset(self):
        return TelegramProfile.objects.filter(user=self.request.user)

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

        # Кастомный эндпоинт для работы с профилем текущего юзера без ID: /api/telegram/current/

    @action(detail=False, methods=['get', 'post', 'put', 'patch', 'delete'])
    def current(self, request):
        instance = TelegramProfile.objects.filter(user=request.user).first()

        # GET: Получить данные
        if request.method == 'GET':
            if not instance:
                return Response({"tg_profile": ""}, status=status.HTTP_200_OK)
            serializer = self.get_serializer(instance)
            return Response(serializer.data)

        # POST или PUT/PATCH: Создать или Обновить
        elif request.method in ['POST', 'PUT', 'PATCH']:
            partial = request.method == 'PATCH'
            if instance:
                serializer = self.get_serializer(instance, data=request.data, partial=partial)
            else:
                serializer = self.get_serializer(data=request.data)

            serializer.is_valid(raise_exception=True)
            serializer.save(user=request.user)
            return Response(serializer.data)

        # DELETE: Удалить привязку
        elif request.method == 'DELETE':
            if instance:
                instance.delete()
                return Response(status=status.HTTP_204_NO_CONTENT)
            return Response({"detail": "Не найдено"}, status=status.HTTP_444_NOT_FOUND)
        return None