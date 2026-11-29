--------------------------- MODULE HtmlAssets ---------------------------
EXTENDS Naturals, FiniteSets
VARIABLES staged, published, theme, fill, selected, phase
vars == <<staged, published, theme, fill, selected, phase>>
Assets == {"html", "css", "js", "fonts", "dark.svg", "light.svg", "light-filled.svg"}
Variant(t, f) == IF t = "dark" THEN "dark.svg"
                 ELSE IF f = "filled" THEN "light-filled.svg" ELSE "light.svg"
Init == /\ staged = {} /\ published = {} /\ theme = "dark" /\ fill = "dots"
        /\ selected = Variant(theme, fill) /\ phase = "staging"
Stage == /\ phase = "staging" /\ staged # Assets
         /\ \E a \in Assets \ staged: staged' = staged \cup {a}
         /\ UNCHANGED <<published, theme, fill, selected, phase>>
Publish == /\ phase = "staging" /\ staged = Assets
           /\ published' = staged /\ phase' = "served"
           /\ UNCHANGED <<staged, theme, fill, selected>>
ToggleTheme == /\ phase = "served" /\ theme' = IF theme = "dark" THEN "light" ELSE "dark"
               /\ selected' = Variant(theme', fill)
               /\ UNCHANGED <<staged, published, fill, phase>>
ToggleFill == /\ phase = "served" /\ fill' = IF fill = "dots" THEN "filled" ELSE "dots"
              /\ selected' = Variant(theme, fill')
              /\ UNCHANGED <<staged, published, theme, phase>>
Done == /\ phase = "served" /\ UNCHANGED vars
Next == Stage \/ Publish \/ ToggleTheme \/ ToggleFill \/ Done
Spec == Init /\ [][Next]_vars
CompleteBundle == phase = "served" => published = Assets
SameOriginImage == selected \in {"dark.svg", "light.svg", "light-filled.svg"}
PaletteMatches == selected = Variant(theme, fill)
ImageAvailable == phase = "served" => selected \in published
=============================================================================
