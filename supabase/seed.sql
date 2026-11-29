insert into public.styles(id,slug,version,name,description,prompt_template) values
('44be8cc5-9c80-4aaf-8487-ef183c170701','npc',1,'NPC 일러스트','따뜻한 색과 또렷한 실루엣의 모험 동료','An original cozy RPG companion with hand-painted shapes, gentle contour lines and warm earthy colors.'),
('44be8cc5-9c80-4aaf-8487-ef183c170702','storybook',1,'동화','종이 위 번진 수채화로 그린 동화의 한 장면','A hand-painted watercolor picture-book illustration with transparent washes, granulated pigment and soft paper texture.'),
('44be8cc5-9c80-4aaf-8487-ef183c170703','soft-3d',1,'3D풍 2D 일러스트','둥근 형태와 부드러운 빛을 담은 한 장의 그림','A flat finished illustration with the visual treatment of a soft 3D clay render, rounded forms and gentle bounce lighting.')
on conflict(slug,version) do nothing;
