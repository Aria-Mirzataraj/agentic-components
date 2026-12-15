// The "Agentic chat" block for the editor. Written with the editor's own globals (wp.element.createElement) instead of
// JSX, so it needs no build step. The editor shows a placeholder; the published page shows the real chat, which
// embed.php renders on the server.
;(function (wp) {
    const el = wp.element.createElement
    const { Placeholder, TextControl, PanelBody } = wp.components
    const { InspectorControls, useBlockProps } = wp.blockEditor

    wp.blocks.registerBlockType("agentic/chat", {
        apiVersion: 3,
        title: "Agentic chat",
        icon: "format-chat",
        category: "widgets",
        description: "An AI chat. Set it up under Settings → Agentic Chat.",
        attributes: { height: { type: "string", default: "640px" } },
        edit({ attributes, setAttributes }) {
            return el(
                "div",
                useBlockProps(),
                el(
                    InspectorControls,
                    null,
                    el(
                        PanelBody,
                        { title: "Size" },
                        el(TextControl, {
                            label: "Height",
                            help: "Any CSS length, such as 640px or 80vh.",
                            value: attributes.height,
                            onChange: (height) => setAttributes({ height })
                        })
                    )
                ),
                el(Placeholder, { icon: "format-chat", label: "Agentic chat", instructions: "The chat appears here on the published page." })
            )
        },
        // Rendered on the server, so the saved post holds no copy of the chat that could go stale.
        save: () => null
    })
})(window.wp)
