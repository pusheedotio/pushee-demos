import Pushee
import SwiftUI

/// The SDK's drop-in message center. Read, delete (swipe left), toggle read (swipe right) and
/// "Mark all read" come with the view.
struct InboxScreen: View {
    @EnvironmentObject private var model: AppModel
    @ObservedObject var inbox: PusheeInbox

    var body: some View {
        NavigationStack {
            PusheeInboxView(inbox: inbox) { message in
                if let link = message.deepLink, let url = URL(string: link) {
                    model.handle(url: url)
                }
            }
            .navigationTitle("Inbox")
        }
        .badge(inbox.unreadCount)
    }
}
