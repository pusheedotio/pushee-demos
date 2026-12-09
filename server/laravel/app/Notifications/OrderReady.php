<?php

namespace App\Notifications;

use App\Models\User;
use App\Support\Brewly;
use Illuminate\Notifications\Notification;
use Pushee\Laravel\PusheeMessage;

/**
 * "Your Flat White is ready" through the package's `pushee` channel. The channel routes it to the
 * user's external id (User::routeNotificationForPushee) and derives the idempotency key from the
 * notification id, so a retried (queued) send never pushes twice.
 */
class OrderReady extends Notification
{
    public function __construct(public readonly string $orderId) {}

    /**
     * @return list<string>
     */
    public function via(User $notifiable): array
    {
        return ['pushee'];
    }

    public function toPushee(User $notifiable): PusheeMessage
    {
        $template = Brewly::find('templates', 'name', 'Order ready');
        $variables = [
            'drink' => Brewly::drinkName($notifiable->tags['favorite_drink'] ?? 'coffee'),
            'store' => Brewly::storeIn($notifiable->tags['city'] ?? null)['name'],
        ];

        return PusheeMessage::create(Brewly::render($template['title'], $variables), Brewly::render($template['body'], $variables))
            ->url($template['url'], key: 'url')
            ->with('order_id', $this->orderId)
            ->threadId('orders');
    }
}
