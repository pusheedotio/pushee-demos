import ActivityKit
import SwiftUI
import WidgetKit

@main
struct BrewlyWidgets: WidgetBundle {
    var body: some Widget {
        OrderLiveActivity()
    }
}

struct OrderLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: OrderActivityAttributes.self) { context in
            HStack(spacing: 12) {
                Image(systemName: "cup.and.saucer.fill")
                    .font(.title2)
                    .foregroundStyle(.brown)
                VStack(alignment: .leading, spacing: 2) {
                    Text(context.state.status).font(.headline)
                    Text("\(context.attributes.storeName) · \(context.attributes.orderId)")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
                Spacer()
                minutes(context.state.minutesLeft).font(.title3.monospacedDigit())
            }
            .padding()
            .activityBackgroundTint(Color(.systemBackground))
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Image(systemName: "cup.and.saucer.fill").foregroundStyle(.brown)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    minutes(context.state.minutesLeft)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    Text("\(context.state.status) at \(context.attributes.storeName)")
                }
            } compactLeading: {
                Image(systemName: "cup.and.saucer.fill").foregroundStyle(.brown)
            } compactTrailing: {
                minutes(context.state.minutesLeft)
            } minimal: {
                Image(systemName: "cup.and.saucer.fill").foregroundStyle(.brown)
            }
        }
    }

    private func minutes(_ value: Int) -> Text {
        value > 0 ? Text("\(value) min") : Text("Ready")
    }
}
